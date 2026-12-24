// Dedicated cron Worker: no internet-facing write route. Binds the same D1 database as Pages.
import { runWorkflowBatch } from "../workflow-engine.ts";
import { effectiveFlags } from "../portal-permissions.ts";
import { calendarSetup, syncCalendar, setState } from "../advanced/notion-calendar.ts";
import { docsSetup, syncDocs } from "../advanced/notion-docs.ts";
import { withNotionLock } from "../advanced/notion-lock.ts";
import type { Env } from "../types.ts";
import { DEFAULT_SITE, recordUptime } from "../site-health.ts";
import { pruneAnalytics } from "../site-analytics.ts";
export default {
  fetch(){return new Response("Not found",{status:404});},
  async scheduled(_event:unknown, env:Env) {
    // Uptime history for Site health runs on every tick, separate from (and before) the Notion sync.
    if(env.DB){try{await recordUptime(env.DB,(env.SITE_URL?.trim()||DEFAULT_SITE).replace(/\/$/,""));if(new Date().getUTCHours()===7&&new Date().getUTCMinutes()<5)await pruneAnalytics(env.DB);}catch{/* a failed check must not stop the sync */}}
    if(env.WORKFLOW_AUTO_SYNC_ENABLED!=="true" || !env.DB) return;
    const db=env.DB;
    const start=new Date().toISOString();
    const claim=await db.prepare("UPDATE workflow_scheduler_state SET state='running',started_at=?1,finished_at=NULL,detail=NULL WHERE id=1 AND state!='running'").bind(start).run();
    if(!claim.meta.changes) return; // interrupted job requires explicit operator review
    let state="complete";const details:string[]=[];
    try{
      const batch=await runWorkflowBatch(db,env,"workflow-scheduler@system.invalid");
      details.push(...batch.details);
      if(batch.state==="disabled")details.push("HQ delivery disabled.");
      if(env.WORKFLOW_ADVANCED_SYNC_ENABLED==="true"){
        const flags=effectiveFlags(env,(await db.prepare("SELECT feature,enabled FROM portal_feature_switches").all<{feature:string;enabled:number}>()).results);
        const configured={...env,ADVANCED_NOTION_ENABLED:flags.ADVANCED_PORTAL_ENABLED&&flags.ADVANCED_NOTION_ENABLED?"true":"false"};
        if(calendarSetup(configured)){
          try{
            const result=await withNotionLock(db,"calendar",()=>syncCalendar(configured,db));
            if(result){await setState(db,"calendar_last",JSON.stringify(result));await setState(db,"calendar_error",null);details.push(`Calendar: ${result.from_notion} pulled, ${result.to_notion} pushed, ${result.conflicts} conflicts.`);if(result.problems.length)state="failed";}
            else{details.push("Calendar lock held; skipped.");state="failed";}
          }catch{details.push("Calendar synchronization failed.");state="failed";}
        }
        if(docsSetup(configured)){
          try{const r=await withNotionLock(db,"docs",()=>syncDocs(configured,db));if(r){details.push(`Documents: ${r.added} added, ${r.updated} updated, ${r.pending} pending.`);if(r.problems.length)state="failed";}else{details.push("Document lock held; skipped.");state="failed";}}
          catch{details.push("Document synchronization failed.");state="failed";}
        }
      }
      if(details.some(d=>/failed|needs review/i.test(d)))state="failed";
    }catch{state="failed";details.push("Scheduled workflow interrupted; inspect queue and provider configuration.");}
    finally{
      await db.prepare("UPDATE workflow_scheduler_state SET state=?1,finished_at=?2,detail=?3 WHERE id=1 AND started_at=?4").bind(state,new Date().toISOString(),details.join(" ").slice(0,2000),start).run();
    }
  },
};

