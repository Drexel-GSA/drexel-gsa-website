// Use manual redirects; non-2xx responses fail closed. Pages/Workers may not support redirect:"error" without a compatibility flag.
/** Public Sanity -> private Notion archive. Reads only published, known site types.
 * The archive is a textual revision index, not a binary asset backup. */
import type { D1Database, Env } from "./types.ts";
import { workflowNotionConfig, previewWorkflowSync, workflowNotionInput } from "./workflow-sync.ts";
import { SANITY_API } from "./sanity.ts";

const types = ["event","post","page","boardTerm","resource","organization","governingDocument","siteSettings"];
const fields = ["title","summary","description","intro","links","link","relatedEvents","issueMonth","audience","category","department","kind","academicYear","startsAt","endsAt","status","venue","modality","dateTentative","previousStartsAt","onlineDetails","accessibility","registrationUrl","registrationOpensAt","registrationClosesAt","soldOut","formerSlugs","publishedOn","verifiedOn","adoptedOn","amendedOn","eligibility","cost","body","members","dates","image","gallery","pdf","slug","url","email","dragonLinkUrl","socialLinks","homeShortcuts","eboardApplication","currentBoardTerm","featuredAnnouncement"];
// Explicit nested projection; do not copy arbitrary metadata, contacts or source IDs.
const nested = new Set(["_type","_key","_ref","current","text","style","children","listItem","level","marks","markDefs","href","asset","alt","credit","name","role","department","bio","headshot","startsAt","endsAt","status","previousStartsAt","dateTentative","venue","note","registrationUrl","soldOut","gallery","label","url","open"]);
function safe(v:unknown, depth=0):unknown {
  if(depth>12) return null;
  if(v===null || typeof v==="string" || typeof v==="boolean" || typeof v==="number") return v;
  if(Array.isArray(v)) return v.map(x=>safe(x,depth+1));
  if(v && typeof v==="object") return Object.fromEntries(Object.entries(v).filter(([k])=>nested.has(k)).map(([k,x])=>[k,safe(x,depth+1)]));
  return null;
}
const idPattern=/^[a-zA-Z0-9_.:-]{1,150}$/;
async function hash(x:string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(x)))).map(x=>x.toString(16).padStart(2,"0")).join("");
}
export async function archiveProjection(doc:Record<string,unknown>) {
  const id=doc._id, rev=doc._rev, type=doc._type;
  if(typeof id!=="string" || !idPattern.test(id) || /^(drafts|versions)\./.test(id) ||
     typeof rev!=="string" || !idPattern.test(rev) || typeof type!=="string" || !types.includes(type)) throw new Error("Unexpected published document.");
  const documentId=await hash(id), revisionId=await hash(rev);
  const title=String(doc.title??doc.academicYear??type).trim().slice(0,150) || type;
  const publicData=Object.fromEntries(fields.filter(k=>Object.hasOwn(doc,k)).map(k=>[k,safe(doc[k])]));
  const complete=JSON.stringify({source_id:id,source_revision:rev,type,fields:publicData});
  // Preserve revision identity; explicitly flag oversize records instead of silently truncating.
  const publicText=complete.length<=20_000?complete:JSON.stringify({source_id:id,source_revision:rev,type,oversize:true,original_length:complete.length,title});
  const base="https://drexelgsa.pages.dev";
  const slug=(doc.slug as {current?:unknown}|undefined)?.current;
  const path=type==="page" && id==="aboutPage"?"/about":type==="page" && id==="getInvolvedPage"?"/get-involved":type==="event" && typeof slug==="string" && /^[a-z0-9-]{1,80}$/.test(slug)?"/events/"+slug:
    ({event:"/events",boardTerm:"/about",resource:"/resources",organization:"/organizations",governingDocument:"/governance"} as Record<string,string>)[type]??"/";
  const payload={public_approved:true,document_id:documentId,revision_id:revisionId,title,public_url:base+path,public_text:publicText};
  previewWorkflowSync(workflowNotionInput("notion_website",payload));
  return {documentId,revisionId,payload,oversize:complete.length>20_000};
}
export async function scanPublishedWebsite(db:D1Database,env:Env,fetcher:typeof fetch=fetch) {
  if(env.WORKFLOW_NOTION_WRITE_ENABLED!=="true" || env.WORKFLOW_WEBSITE_ARCHIVE_ENABLED!=="true" || !workflowNotionConfig(env,"notion_website")) return {state:"disabled",queued:0};
  const project=env.SANITY_PROJECT_ID?.trim(), dataset=env.SANITY_DATASET?.trim()||"production";
  if(!project || !/^[a-z0-9]+$/.test(project) || !/^[a-z0-9_-]+$/.test(dataset)) return {state:"not_configured",queued:0};
  const cursor=(await db.prepare("SELECT cursor FROM workflow_scan_state WHERE id=1").first<{cursor:string}>())!.cursor;
  try {
    const url=new URL(`https://${project}.api.sanity.io/${SANITY_API}/data/query/${dataset}`);
    url.searchParams.set("perspective","published");
    url.searchParams.set("query",`*[_type in $types && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && _id > $cursor] | order(_id asc)[0...10]{_id,_rev,_type,${fields.join(",")}}`);
    url.searchParams.set("$types",JSON.stringify(types));
    url.searchParams.set("$cursor",JSON.stringify(cursor));
    // Public dataset, no Sanity write credential needed for this reader.
    const res=await fetcher(url,{redirect:"manual",signal:AbortSignal.timeout(10_000)});
    if(!res.ok) throw new Error("Read refused");
    const {result}=await res.json() as {result?:Record<string,unknown>[]};
    if(!Array.isArray(result)||result.length>10) throw new Error("Invalid scan");
    const rows=await Promise.all(result.map(archiveProjection));
    const next=result.length===10?String(result.at(-1)!._id):"";
    if(result.some((d,i)=>String(d._id)<=(i?String(result[i-1]._id):cursor))) throw new Error("Unordered scan");
    // Idempotent inserts; cursor CAS protects against overlapping sweeps.
    const tx=await db.batch([
      ...rows.map(r=>db.prepare("INSERT OR IGNORE INTO workflow_website_outbox(event_uuid,record_key,payload) VALUES(?,?,?)").bind(r.documentId,r.revisionId,JSON.stringify(r.payload))),
      db.prepare("UPDATE workflow_scan_state SET cursor=?,scanned_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),last_error=? WHERE id=1 AND cursor=?").bind(next,rows.some(r=>r.oversize)?"Oversize published revision indexed without full text; retain Sanity export.":null,cursor),
    ]);
    return {state:"scanned",queued:tx.slice(0,-1).reduce((sum,r)=>sum+(r.meta.changes??0),0)};
  } catch {
    await db.prepare("UPDATE workflow_scan_state SET last_error='Published website scan failed; cursor preserved.' WHERE id=1 AND cursor=?").bind(cursor).run();
    return {state:"retry",queued:0};
  }
}
