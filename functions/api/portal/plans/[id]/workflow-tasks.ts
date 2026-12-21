/** Department-owned, reviewed tasks. The legacy calendar and its Notion sync are read-only for these records. */
import { pageScope, scopeMatches } from "../../../../../server/action-guard.ts";
import { canChangeWorkflowTask, canViewWorkflowTask, type WorkflowHost, type WorkflowTaskRecord } from "../../../../../server/event-workflow-access.ts";
import { stepsFor, ownerOf, type Plan } from "../../../../../server/event-plans.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import type { PortalContext } from "../../../../../server/types.ts";
import { int, oneOf } from "../../../../../server/validate.ts";

type Host = WorkflowHost & {id:number;event_uuid:string};
const taskColumns = "id,title,department,due_on,status,workflow_review_required";
async function loadHost(ctx: PortalContext) {
  const id = idParam(ctx);
  const host = await ctx.env.DB.prepare("SELECT id,event_uuid,department,created_by,status FROM event_plans WHERE id=?1").bind(id).first<Host>();
  if (!host) throw new HttpError(404,"Event plan not found.");
  return host;
}
async function loadTasks(ctx: PortalContext, host: Host) {
  return (await ctx.env.DB.prepare(`SELECT ${taskColumns} FROM advanced_deadlines WHERE workflow_event_uuid=?1 AND kind='task' AND workflow_task_key<>'__event' ORDER BY due_on,id`).bind(host.event_uuid).all<WorkflowTaskRecord>()).results;
}

export const onRequestGet = portal(async ctx => {
  const host = await loadHost(ctx);
  const tasks = (await loadTasks(ctx,host)).filter(t=>canViewWorkflowTask(ctx.data,host,t));
  if (!tasks.length && !scopeMatches(ctx.data,pageScope(ctx.data,"plans"),{department:host.department,email:host.created_by})) {
    // The existing fixed-owner checklist may be visible without any supplemental assignments.
    const p=await ctx.env.DB.prepare("SELECT * FROM event_plans WHERE id=?1").bind(host.id).first<Plan>();
    if (!p || !stepsFor(p).some(s=>scopeMatches(ctx.data,pageScope(ctx.data,"plans"),{department:ownerOf(s,p), ...(s.owner==="plan"?{email:host.created_by,memberId:p.lead_member_id}:{})}))) throw new HttpError(404,"Event plan not found.");
  }
  return json({eventStatus:host.status,tasks:tasks.map(t=>({...t,can_status:canChangeWorkflowTask(ctx.data,host,t)}))});
});

export const onRequestPost = portal(async ctx => {
  const host = await loadHost(ctx);
  const body = await readJson(ctx.request, 1000);
  const taskId = int(body,"taskId",{min:1,max:1e9,required:true})!;
  const status = oneOf(body,"status",["todo","doing","done"] as const,true)!;
  if (Object.keys(body).some(k=>k!=="taskId"&&k!=="status")) throw new HttpError(400,"Only task status may be changed here.");
  const task=await ctx.env.DB.prepare(`SELECT ${taskColumns} FROM advanced_deadlines WHERE id=?1 AND workflow_event_uuid=?2 AND kind='task' AND workflow_task_key<>'__event'`).bind(taskId,host.event_uuid).first<WorkflowTaskRecord>();
  if(!task || !canViewWorkflowTask(ctx.data,host,task)) throw new HttpError(404,"Task not found.");
  if(!canChangeWorkflowTask(ctx.data,host,task)) throw new HttpError(403,"You may only update a task assigned to your permitted department while its event is planning.");
  if(task.status===status) return json({task:{...task,can_status:true}});
  const [changed] = await ctx.env.DB.batch([
    ctx.env.DB.prepare(`UPDATE advanced_deadlines SET status=?1,
       done_at=CASE WHEN ?1='done' THEN COALESCE(done_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ELSE NULL END,
       done_by=CASE WHEN ?1='done' THEN COALESCE(done_by,?2) ELSE NULL END,
       updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_by=?2
      WHERE id=?3 AND workflow_event_uuid=?4 AND kind='task' AND status IS ?5
       AND EXISTS(SELECT 1 FROM event_plans WHERE id=?6 AND event_uuid=?4 AND status='planning')
       RETURNING ${taskColumns}`).bind(status,ctx.data.member.email,taskId,host.event_uuid,task.status,host.id),
    // A durable audit only records the transition if the preceding atomic update matched.
    // The migration trigger queues an independently versioned task mirror update. Delivery remains disabled.
    ctx.env.DB.prepare("INSERT INTO audit_log(actor_email,action,entity,entity_id,detail) SELECT ?1,'workflow_status','event_task',?2,?3 WHERE changes() > 0").bind(ctx.data.member.email,taskId,JSON.stringify({plan_id:host.id,status})),
  ]);
  const result=changed.results[0] as WorkflowTaskRecord|undefined;
  if(!result) throw new HttpError(409,"Task or event changed. Refresh before editing.");
  return json({task:{...result,can_status:true}});
});
