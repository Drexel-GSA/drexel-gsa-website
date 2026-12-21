/** Super-admin-only integration readiness and outbox status. No provider calls or payloads. */
import { HttpError, json, portal } from "../../../../server/http.ts";
import { superAdmin } from "../../../../server/portal-permissions.ts";
import type { WorkflowNotionEnv } from "../../../../server/workflow-sync.ts";

export const onRequestGet = portal(async ({env,data})=>{
  if (!superAdmin(env,data.member)) throw new HttpError(403,"Only the protected super admin can inspect workflow integration status.");
  const workflowEnv:WorkflowNotionEnv=env;
  const counts=await env.DB.prepare("SELECT target,state,COUNT(*) AS count FROM event_workflow_outbox GROUP BY target,state ORDER BY target,state").all<{target:string;state:string;count:number}>();
  return json({counts:counts.results,notion:{events:!!(workflowEnv.WORKFLOW_NOTION_TOKEN&&workflowEnv.WORKFLOW_NOTION_EVENTS_SOURCE),tasks:!!(workflowEnv.WORKFLOW_NOTION_TOKEN&&workflowEnv.WORKFLOW_NOTION_TASKS_SOURCE),website:!!(workflowEnv.WORKFLOW_NOTION_TOKEN&&workflowEnv.WORKFLOW_NOTION_WEBSITE_SOURCE)},ai:!!env.AI,sanity:!!(env.SANITY_PROJECT_ID&&env.SANITY_DATASET&&env.SANITY_WRITE_TOKEN),delivery:"preview-only"});
});
