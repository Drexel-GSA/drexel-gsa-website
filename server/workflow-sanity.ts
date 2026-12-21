// Use manual redirects; non-2xx responses fail closed. Pages/Workers may not support redirect:"error" without a compatibility flag.
/** Explicitly approved draft creation only. A public dataset is not a private backup.
 * No automatic event publication, date guessing, or overwrite of editor-owned content. */
import { HttpError } from "./http.ts";
import { sanityConfig, sanityQuery, sanityMutate } from "./sanity.ts";
import { audit } from "./guard.ts";
import type { D1Database,Env } from "./types.ts";
type Candidate={id:number;plan_id:number;event_uuid:string;revision:number;title:string;event_date:string;department:string};
const candidatesSql=`SELECT o.id,p.id AS plan_id,p.event_uuid,p.workflow_revision AS revision,p.title,p.event_date,p.department
 FROM event_workflow_outbox o JOIN event_plans p ON p.event_uuid=o.event_uuid AND p.workflow_revision=o.revision
 WHERE o.target='sanity_draft' AND o.operation='upsert' AND o.state='pending'
 AND p.status='planning' AND p.site_event_id IS NULL
 AND NOT EXISTS (SELECT 1 FROM event_workflow_outbox x WHERE x.event_uuid=o.event_uuid AND x.target='sanity_draft' AND x.state IN ('processing','conflict','failed'))`;
export async function draftCandidates(db:D1Database) {
  return (await db.prepare(candidatesSql+" ORDER BY o.id LIMIT 30").all<Candidate>()).results;
}
export async function createApprovedDraft(db:D1Database,env:Env,actor:string,id:number,fetcher:typeof fetch=fetch) {
  if(env.WORKFLOW_SANITY_DRAFT_ENABLED!=="true") throw new HttpError(409,"Sanity draft delivery is disabled.");
  if(!Number.isSafeInteger(id)||id<1) throw new HttpError(400,"Choose a current draft candidate.");
  const p=await db.prepare(candidatesSql+" AND o.id=?").bind(id).first<Candidate>();
  if(!p||!/^[a-f0-9]{32}$/.test(p.event_uuid)||!p.title.trim()||p.title.length>120) throw new HttpError(409,"Candidate changed, is already linked, or needs a public title of at most 120 characters.");
  const c=sanityConfig(env,(input,init)=>fetcher(input,{...init,redirect:"manual",signal:AbortSignal.timeout(15_000)}));
  if(!/^[a-z0-9_-]+$/.test(c.dataset)) throw new HttpError(409,"Invalid dataset configuration.");
  const docId="workflow-"+p.event_uuid;
  const claim=await db.prepare(`UPDATE event_workflow_outbox SET state='processing',attempts=attempts+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id=? AND state='pending' AND EXISTS(SELECT 1 FROM event_plans WHERE id=? AND workflow_revision=? AND site_event_id IS NULL AND status='planning')
    AND NOT EXISTS(SELECT 1 FROM event_workflow_outbox WHERE event_uuid=? AND target='sanity_draft' AND state IN ('processing','failed','conflict'))`).bind(id,p.plan_id,p.revision,p.event_uuid).run();
  if(!claim.meta.changes) throw new HttpError(409,"Candidate changed or delivery is already running.");
  try {
    const n=await sanityQuery<number>(c,'count(*[_id in [$draft,$live]])',{draft:"drafts."+docId,live:docId});
    if(n!==0) throw new Error("Existing document");
    // Public title has been explicitly approved by the super admin. No D1 notes, tasks,
    // purchase flags, identities, or tentative dates/times go to Sanity.
    const mutation=await sanityMutate(c,[{create:{_id:"drafts."+docId,_type:"event",title:p.title,slug:{_type:"slug",current:docId},status:"scheduled"}}]);
    if(!mutation.results?.some(r=>r.id==="drafts."+docId && r.operation==="create")) throw new Error("Unexpected draft result");
    const linked=await db.batch([
      db.prepare("INSERT INTO site_owners(doc_id,department,created_by) VALUES(?,?,?)").bind(docId,p.department,actor),
      db.prepare("UPDATE event_plans SET site_event_id=? WHERE id=? AND workflow_revision=? AND site_event_id IS NULL").bind(docId,p.plan_id,p.revision),
      audit(db,actor,"workflow_create_draft","site:event",p.plan_id,{id:docId,revision:p.revision}),
    ]);
    if(!linked[1].meta.changes) throw new Error("Source changed during delivery");
    await db.prepare("UPDATE event_workflow_outbox SET state='synced',last_error=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND state='processing'").bind(id).run();
    return {state:"synced",detail:"Website draft created and linked. Complete and publish it through Website after review."};
  } catch {
    await db.prepare("UPDATE event_workflow_outbox SET state='conflict',last_error='Draft outcome requires reconciliation; do not retry before checking Sanity.',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND state='processing'").bind(id).run();
    return {state:"conflict",detail:"Draft delivery needs review. Check the deterministic Sanity draft ID before retrying."};
  }
}
