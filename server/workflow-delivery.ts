/** Explicit, single-item Notion delivery with a durable, exclusive D1 claim.
 * A lost/uncertain request remains blocked for review; never automatically reclaim
 * an expired processing row because Notion creates are not idempotent.
 */
import { audit } from "./guard.ts";
import { HttpError } from "./http.ts";
import { pushWorkflowNotion, workflowNotionConfig, workflowNotionInput } from "./workflow-sync.ts";
import type { D1Database, Env } from "./types.ts";

type Row = {id:number;target:"notion_event"|"notion_task"|"notion_website"|"notion_request";payload:string;operation:"upsert"|"archive";attempts:number};
export async function deliverNextNotion(db:D1Database,env:Env,actor:string,fetcher:typeof fetch=fetch, queue:"events"|"website"|"requests"="events") {
  if (env.WORKFLOW_NOTION_WRITE_ENABLED !== "true" || (queue==="website" && env.WORKFLOW_WEBSITE_ARCHIVE_ENABLED!=="true") || (queue==="requests" && env.WORKFLOW_REQUEST_SYNC_ENABLED!=="true")) throw new HttpError(409,"Notion delivery is disabled in Cloudflare.");
  const table = queue==="website" ? "workflow_website_outbox" : queue==="requests" ? "workflow_request_outbox" : "event_workflow_outbox";
  const allowed = (queue==="website" ? ["notion_website"] as const : queue==="requests" ? ["notion_request"] as const : ["notion_event","notion_task"] as const).filter(t=>workflowNotionConfig(env,t));
  if (!allowed.length) throw new HttpError(409,"Configure separate GSA HQ Notion data sources first.");
  // A per-queue lock serializes workflow writes across Cloudflare requests.
  // Earlier unresolved rows for the same key prevent out-of-order writes.
  const row=await db.prepare(`UPDATE ${table} SET state='processing', attempts=attempts+1,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id=(SELECT o.id FROM ${table} o
      WHERE o.state='pending' AND o.target IN (SELECT value FROM json_each(?1))
        AND (o.next_attempt_at IS NULL OR o.next_attempt_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        AND NOT EXISTS(SELECT 1 FROM ${table} p
          WHERE p.target=o.target AND p.event_uuid=o.event_uuid AND p.record_key=o.record_key AND p.id<o.id AND p.state!='synced')
      ORDER BY o.id LIMIT 1)
      AND NOT EXISTS(SELECT 1 FROM ${table} WHERE state='processing' AND target IN (SELECT value FROM json_each(?1)))
    RETURNING id,target,payload,operation,attempts`).bind(JSON.stringify(allowed)).first<Row>();
  if (!row) return {state:"idle",detail:"No eligible pending update. Conflicts or interrupted deliveries require review."};
  let state:"synced"|"pending"|"failed"|"conflict"="conflict";
  let detail="Unexpected delivery error. Review before retrying.";
  let retryAfter:number|null=null;
  try {
    const result=await pushWorkflowNotion(env,workflowNotionInput(row.target,row.payload,row.operation),{confirmed:true,fetcher});
    if (["synced","unchanged","stale"].includes(result.status)) {
      state="synced";detail=result.status==="stale"?"A newer mirrored revision already exists.":"Mirror is up to date.";
    } else if (result.status==="retry" && row.attempts<5) {
      state="pending";retryAfter=result.retryAfterSeconds??60;detail="Provider temporarily unavailable; retry after the delay.";
    } else if (["conflict","retry"].includes(result.status)) {
      state="conflict";detail="Delivery needs review before retrying.";
    } else {
      state="failed";detail="Mirror update rejected. Review credentials and source configuration.";
    }
  } catch { /* uncertain outcome: keep blocked */ }
  const next=retryAfter===null?null:new Date(Date.now()+retryAfter*1000).toISOString();
  await db.batch([
    db.prepare(`UPDATE ${table} SET state=?1,next_attempt_at=?2,last_error=?3,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?4 AND state='processing'`).bind(state,next,state==="synced"?null:detail,row.id),
    audit(db,actor,"workflow_delivery",table,row.id,{state,target:row.target}),
  ]);
  return {state,detail};
}
