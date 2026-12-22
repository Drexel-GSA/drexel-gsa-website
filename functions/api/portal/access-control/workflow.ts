/** Super-admin-only integration readiness and safe read-only provider checks. */
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { superAdmin } from "../../../../server/portal-permissions.ts";
import { overLimit } from "../../../../server/guard.ts";
import { deliverNextNotion } from "../../../../server/workflow-delivery.ts";
import { runWorkflowBatch } from "../../../../server/workflow-engine.ts";
import { draftCandidates, createApprovedDraft } from "../../../../server/workflow-sanity.ts";
import { listInbound, decideInbound, scanInbound } from "../../../../server/workflow-inbound.ts";
import { verifyWorkflowConnections } from "../../../../server/workflow-health.ts";

export const onRequestGet = portal(async ({env,data,request})=>{
  if (!superAdmin(env,data.member)) throw new HttpError(403,"Only the protected super admin can inspect workflow integration status.");
  const counts=await env.DB.prepare("SELECT target,state,COUNT(*) AS count FROM (SELECT target,state FROM event_workflow_outbox UNION ALL SELECT target,state FROM workflow_website_outbox UNION ALL SELECT target,state FROM workflow_request_outbox) GROUP BY target,state ORDER BY target,state").all<{target:string;state:string;count:number}>();
  const verify=new URL(request.url).searchParams.get("verify")==="1";
  if (verify && await overLimit(env.DB,"workflow-health:"+data.member.id,60,5)) throw new HttpError(429,"Please wait a minute before checking connections again.");
  const checks=verify ? await verifyWorkflowConnections(env) : null;
  return json({inboundEnabled:env.WORKFLOW_INBOUND_REVIEW_ENABLED==="true",proposals:await listInbound(env.DB),scheduler:await env.DB.prepare("SELECT state,started_at,finished_at,detail FROM workflow_scheduler_state WHERE id=1").first(),counts:counts.results,drafts:env.WORKFLOW_SANITY_DRAFT_ENABLED==="true"?await draftCandidates(env.DB):[],draftEnabled:env.WORKFLOW_SANITY_DRAFT_ENABLED==="true",archiveEnabled:env.WORKFLOW_WEBSITE_ARCHIVE_ENABLED==="true",requestEnabled:env.WORKFLOW_REQUEST_SYNC_ENABLED==="true",scan:await env.DB.prepare("SELECT scanned_at,last_error FROM workflow_scan_state WHERE id=1").first(),notion:{events:!!(env.WORKFLOW_NOTION_TOKEN&&env.WORKFLOW_NOTION_EVENTS_SOURCE),tasks:!!(env.WORKFLOW_NOTION_TOKEN&&env.WORKFLOW_NOTION_TASKS_SOURCE),website:!!(env.WORKFLOW_NOTION_TOKEN&&env.WORKFLOW_NOTION_WEBSITE_SOURCE),requests:!!(env.WORKFLOW_NOTION_TOKEN&&env.WORKFLOW_NOTION_REQUESTS_SOURCE)},ai:!!env.AI,sanity:!!(env.SANITY_PROJECT_ID&&env.SANITY_WRITE_TOKEN),delivery:env.WORKFLOW_NOTION_WRITE_ENABLED==="true"?"manual-notion":"disabled",checks});
});

export const onRequestPost = portal(async ({env,data,request})=>{
  if (!superAdmin(env,data.member)) throw new HttpError(403,"Only the protected super admin can deliver workflow updates.");
  const body=await readJson(request,1000);
  if(!["deliver-next","sync-batch","create-sanity-draft","scan-inbound","apply-inbound","dismiss-inbound"].includes(String(body.action)) || body.confirmed!==true) throw new HttpError(400,"Confirm the Notion delivery first.");
  if(await overLimit(env.DB,"workflow-delivery:"+data.member.id,60,8)) throw new HttpError(429,"Please wait before sending another update.");
  if(body.action==="scan-inbound") return json(await scanInbound(env.DB,env));
  if(body.action==="apply-inbound"||body.action==="dismiss-inbound"){
    if(env.WORKFLOW_INBOUND_REVIEW_ENABLED!=="true") throw new HttpError(409,"HQ inbound review is disabled.");
    const id=Number(body.id);if(!Number.isSafeInteger(id)||id<1)throw new HttpError(400,"Invalid proposal ID.");
    return json(await decideInbound(env.DB,id,data.member.email,body.action==="apply-inbound"?"apply":"dismiss"));
  }
  if(body.action==="sync-batch") return json(await runWorkflowBatch(env.DB,env,data.member.email));
  if(body.action==="create-sanity-draft") return json(await createApprovedDraft(env.DB,env,data.member.email,Number(body.id)));
  return json(await deliverNextNotion(env.DB,env,data.member.email));
});
