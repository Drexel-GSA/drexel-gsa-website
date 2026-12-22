/** Approved changes only; the Notion page's canonical snapshot remains server-owned. */
import { digest, previewWorkflowSync, textOf, workflowNotionConfig, workflowNotionInput, type NotionPage } from "./workflow-sync.ts";
import { HttpError } from "./http.ts";
import type { D1Database, Env } from "./types.ts";

type Target = "notion_event"|"notion_task";
type Patch = {title?:string;event_date?:string;status?:"todo"|"doing"|"done"};
type Proposal = {id:number;target:Target;event_uuid:string;record_key:string;revision:number;patch:string;state:string};
const validId=(s:unknown):s is string=>typeof s==="string" && /^[a-f0-9]{8}(?:-?[a-f0-9]{4}){3}-?[a-f0-9]{12}$/i.test(s);
const plainDate=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
export function parseInbound(target:Target, value:string):{request_id:string;patch:Patch} {
  if(value.length>600) throw new Error("Proposal too long");
  const v=JSON.parse(value);
  if(!v||typeof v!=="object"||Array.isArray(v)||typeof v.request_id!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(v.request_id)) throw new Error("Invalid request ID");
  const keys=Object.keys(v).filter(k=>k!=="request_id");
  const patch:Patch={};
  if(target==="notion_event"){
    if(!keys.length||keys.some(k=>!["title","event_date"].includes(k))) throw new Error("Only event title and date may be proposed");
    if("title" in v){if(typeof v.title!=="string"||!v.title.trim()||v.title.length>150||/[\u0000-\u001f]/.test(v.title)) throw new Error("Invalid title");patch.title=v.title.trim();}
    if("event_date" in v){if(!plainDate(v.event_date)) throw new Error("Invalid date");patch.event_date=v.event_date;}
  }else{
    if(keys.length!==1||keys[0]!=="status"||!["todo","doing","done"].includes(v.status)) throw new Error("Only task status may be proposed");
    patch.status=v.status;
  }
  return {request_id:v.request_id,patch};
}

export async function scanInbound(db:D1Database,env:Env,fetcher:typeof fetch=fetch) {
  if(env.WORKFLOW_INBOUND_REVIEW_ENABLED!=="true") return {added:0,rejected:0,configured:false};
  let added=0,rejected=0,configured=false;
  for(const target of ["notion_event","notion_task"] as const){
    const c=workflowNotionConfig(env,target);
    if(!c) continue;
    configured=true;
    // Read requests from a separate property. A malformed, duplicate or manually modified snapshot is never trusted.
    const pages:NotionPage[]=[];let cursor:string|undefined;const seen=new Set<string>();
    for(let i=0;i<10;i++){
      const res=await fetcher("https://api.notion.com/v1/data_sources/"+encodeURIComponent(c.source)+"/query",{method:"POST",headers:{authorization:"Bearer "+c.token,"notion-version":"2025-09-03","content-type":"application/json"},redirect:"manual",signal:AbortSignal.timeout(15000),body:JSON.stringify({page_size:50,filter:{property:"Portal Change Request",rich_text:{is_not_empty:true}},...(cursor?{start_cursor:cursor}:{})})});
      if(!res.ok) throw new Error("HQ change-request source unavailable; verify the Portal Change Request property.");
      const r=await res.json() as {results?:NotionPage[];has_more?:boolean;next_cursor?:string|null};
      if(!Array.isArray(r.results)||typeof r.has_more!=="boolean") throw new Error("Incomplete HQ proposal scan.");
      pages.push(...r.results);
      if(!r.has_more){if(r.next_cursor) throw new Error("Incomplete HQ proposal scan.");cursor=undefined;break;}
      if(!r.next_cursor||seen.has(r.next_cursor)) throw new Error("Repeated HQ proposal cursor.");
      seen.add(r.next_cursor);cursor=r.next_cursor;
    }
    if(cursor) throw new Error("HQ proposal scan limit exceeded. Clear reviewed request fields.");
    const keys=pages.map(p=>textOf(p,"Portal ID","rich_text"));
    for(const p of pages){
      try{
        const key=textOf(p,"Portal ID","rich_text"),request=textOf(p,"Portal Change Request","rich_text");
        const revision=p.properties?.["Portal Revision"]?.number;
        if(!key||!request||!validId(p.id)||p.archived||p.in_trash||keys.filter(k=>k===key).length!==1||p.properties?.["Portal Revision"]?.type!=="number"||!Number.isSafeInteger(revision)||!revision) throw new Error("Invalid page");
        const match=key.match(target==="notion_event"?/^event:([a-f0-9]{32})$/:/^task:([a-f0-9]{32}):([A-Za-z0-9_.:-]{1,180})$/);
        if(!match) throw new Error("Invalid key");
        const event=match[1],record=match[2]??"";
        const row=await db.prepare("SELECT payload,operation FROM event_workflow_outbox WHERE event_uuid=?1 AND record_key=?2 AND target=?3 AND revision=?4 AND state='synced'").bind(event,record,target,revision).first<{payload:string;operation:"upsert"|"archive"}>();
        if(!row||row.operation!=="upsert") throw new Error("No synchronized source record");
        const projection=previewWorkflowSync(workflowNotionInput(target,row.payload,row.operation));
        if(projection.key!==key||projection.revision!==revision||textOf(p,"Name","title")!==projection.title||textOf(p,"Portal Snapshot","rich_text")!==projection.snapshot||textOf(p,"Portal Digest","rich_text")!==await digest(projection)) throw new Error("Canonical snapshot edited");
        const parsed=parseInbound(target,request);
        const unique=JSON.stringify([target,key,parsed.request_id]);
        const result=await db.prepare("INSERT OR IGNORE INTO workflow_inbound_proposals(target,event_uuid,record_key,revision,page_id,proposal_key,patch) VALUES(?1,?2,?3,?4,?5,?6,?7)").bind(target,event,record,revision,p.id,unique,JSON.stringify(parsed.patch)).run();
        added+=result.meta.changes??0;
      }catch{rejected++;}
    }
  }
  return {added,rejected,configured};
}
export async function listInbound(db:D1Database) {
  return (await db.prepare("SELECT p.id,p.target,p.event_uuid,p.record_key,p.revision,p.patch,p.state,p.created_at,     e.title event_title,e.status event_status,e.event_date current_date,     t.title task_title,t.status task_status,     CASE p.target WHEN 'notion_event' THEN e.workflow_revision ELSE t.workflow_task_revision END current_revision     FROM workflow_inbound_proposals p LEFT JOIN event_plans e ON e.event_uuid=p.event_uuid     LEFT JOIN advanced_deadlines t ON t.workflow_event_uuid=p.event_uuid AND t.workflow_task_key=p.record_key     WHERE p.state='pending' ORDER BY p.id LIMIT 100").all()).results;
}
export async function decideInbound(db:D1Database,id:number,actor:string,decision:"apply"|"dismiss"){
  const p=await db.prepare("SELECT * FROM workflow_inbound_proposals WHERE id=?1 AND state='pending'").bind(id).first<Proposal>();
  if(!p) throw new HttpError(404,"Pending proposal not found.");
  if(decision==="dismiss"){
    await db.prepare("UPDATE workflow_inbound_proposals SET state='dismissed',decided_by=?2,decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?1 AND state='pending'").bind(id,actor).run();
    return {state:"dismissed"};
  }
  const patch=JSON.parse(p.patch) as Patch;
  // Recheck stored payload, revision and planning status in the same transaction. No external calls or approvals from Notion.
  parseInbound(p.target,JSON.stringify({request_id:"review",...patch}));
  const update=p.target==="notion_event"?
    db.prepare(`UPDATE event_plans SET title=COALESCE(?1,title),event_date=COALESCE(?2,event_date),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE event_uuid=?3 AND workflow_revision=?4 AND status='planning' AND EXISTS(SELECT 1 FROM workflow_inbound_proposals WHERE id=?5 AND state='pending') RETURNING id`).bind(patch.title??null,patch.event_date??null,p.event_uuid,p.revision,id):
    db.prepare(`UPDATE advanced_deadlines SET status=?1,done_at=CASE WHEN ?1='done' THEN COALESCE(done_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ELSE NULL END,done_by=CASE WHEN ?1='done' THEN COALESCE(done_by,?2) ELSE NULL END,updated_by=?2,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE workflow_event_uuid=?3 AND workflow_task_key=?4 AND workflow_task_revision=?5 AND kind='task' AND EXISTS(SELECT 1 FROM event_plans WHERE event_uuid=?3 AND status='planning') AND EXISTS(SELECT 1 FROM workflow_inbound_proposals WHERE id=?6 AND state='pending') RETURNING id`).bind(patch.status,actor,p.event_uuid,p.record_key,p.revision,id);
  const [changed]=await db.batch([update,
    db.prepare("UPDATE workflow_inbound_proposals SET state=CASE WHEN changes()>0 THEN 'applied' ELSE 'stale' END,decided_by=?2,decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?1 AND state='pending'").bind(id,actor),
    db.prepare("INSERT INTO audit_log(actor_email,action,entity,entity_id,detail) SELECT ?1,'notion_proposal_review','workflow_inbound',id,json_object('state',state,'target',target) FROM workflow_inbound_proposals WHERE id=?2 AND state IN ('applied','stale') AND decided_by=?1").bind(actor,id)]);
  return {state:changed.results.length?"applied":"stale"};
}
