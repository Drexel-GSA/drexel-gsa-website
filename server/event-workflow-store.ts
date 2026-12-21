/** D1-owned planner snapshots and reviewed assignments. No external API calls. */
import type { D1Database } from "./types.ts";
import type { Plan } from "./event-plans.ts";
import type { EventSwarmContext, EventSwarmTask, SwarmAgentStatus, EventSwarmResult } from "./event-swarm.ts";
import { HttpError } from "./http.ts";

export type WorkflowEvent = Plan & { event_uuid: string; workflow_revision: number; created_by: string };
export type PlannerTask = EventSwarmTask & { acceptedAt: string | null; deadlineId: number | null };
export type PlannerRun = {
  id: string; planId: number; eventUuid: string; revision: number;
  context: EventSwarmContext & { warnings?: string[] }; agents: SwarmAgentStatus[]; tasks: PlannerTask[];
  mode: EventSwarmResult["mode"]; status: "ready" | "accepted" | "stale";
  createdAt: string;
};

export async function getWorkflowEvent(db: D1Database, planId: number) {
  return db.prepare("SELECT * FROM event_plans WHERE id = ?1").bind(planId).first<WorkflowEvent>();
}

type RunRow = {
  id: string; plan_id: number; event_uuid: string; revision: number;
  context_json: string; agents_json: string; mode: PlannerRun["mode"]; created_at: string;
  workflow_revision: number; plan_status: string;
};
type TaskRow = {
  task_key: string; title: string; department: string; due: string; help: string; depends_json: string;
  mandatory: number; source: EventSwarmTask["source"]; accepted_at: string | null; deadline_id: number | null;
  actual_due: string | null; actual_created: string | null;
};
export async function getPlannerRun(db: D1Database, planId: number, runId?: string): Promise<PlannerRun | null> {
  const raw = await db.prepare(`
    SELECT r.*,p.workflow_revision,p.status AS plan_status
    FROM event_planner_runs r JOIN event_plans p ON p.id=r.plan_id
    WHERE r.plan_id=?1 AND (?2 IS NULL OR r.id=?2)
    ORDER BY r.created_at DESC,r.rowid DESC LIMIT 1
  `).bind(planId,runId ?? null).first<RunRow>();
  if (!raw) return null;
  const rows = await db.prepare(`
    SELECT t.*, d.id AS deadline_id, d.due_on AS actual_due, d.created_at AS actual_created
    FROM event_planner_tasks t
    JOIN event_planner_runs r ON r.id=t.run_id
    LEFT JOIN advanced_deadlines d ON d.workflow_event_uuid=r.event_uuid AND d.workflow_task_key=t.task_key
    WHERE t.run_id=?1 ORDER BY t.rowid
  `).bind(raw.id).all<TaskRow>();
  const tasks: PlannerTask[] = (rows.results ?? []).map(t => ({
    key:t.task_key,title:t.title,department:t.department,due:t.due,help:t.help,
    dependsOn:JSON.parse(t.depends_json) as string[],mandatory:!!t.mandatory,source:t.source,
    acceptedAt:t.deadline_id ? (t.accepted_at ?? t.actual_created) : null,
    deadlineId:t.deadline_id ?? null,
  }));
  const stale = raw.workflow_revision !== raw.revision || raw.plan_status !== "planning";
  // Historical proposal due dates are retained here; current dates live in the linked calendar rows.
  return {
    id:raw.id, planId:raw.plan_id,eventUuid:raw.event_uuid,revision:raw.revision,
    context:JSON.parse(raw.context_json),agents:JSON.parse(raw.agents_json),tasks,mode:raw.mode,
    status:stale ? "stale" : tasks.some(t => !t.mandatory && t.acceptedAt) ? "accepted" : "ready",
    createdAt:raw.created_at,
  };
}

type SaveInput = {
  planId:number;revision:number;context:EventSwarmContext & {warnings?:string[]};agentResults:SwarmAgentStatus[];
  tasks:EventSwarmTask[];actor:string;mode:EventSwarmResult["mode"];
};
export async function savePlannerRun(db:D1Database, input:SaveInput):Promise<PlannerRun> {
  const {planId,revision,context,agentResults,tasks,actor,mode}=input;
  if (context.planId !== planId || tasks.length > 60 || new Set(tasks.map(t=>t.key)).size !== tasks.length ||
      !["templates","swarm","partial"].includes(mode)) throw new HttpError(400,"Invalid planning snapshot.");
  const id=crypto.randomUUID();
  // Conditional insert and task insert execute atomically: if the event changed during
  // specialist analysis, no run (or task) is written against an obsolete revision.
  await db.batch([
    db.prepare(`
      INSERT INTO event_planner_runs(id,plan_id,event_uuid,revision,context_json,agents_json,mode,actor)
      SELECT ?1,id,event_uuid,workflow_revision,?2,?3,?4,?5 FROM event_plans
      WHERE id=?6 AND workflow_revision=?7 AND status='planning'
    `).bind(id,JSON.stringify(context),JSON.stringify(agentResults),mode,actor,planId,revision),
    db.prepare(`
      INSERT INTO event_planner_tasks(run_id,task_key,title,department,due,help,depends_json,mandatory,source)
      SELECT r.id,json_extract(j.value,'$.key'),json_extract(j.value,'$.title'),
        json_extract(j.value,'$.department'),json_extract(j.value,'$.due'),json_extract(j.value,'$.help'),
        json_extract(j.value,'$.dependsOn'),json_extract(j.value,'$.mandatory'),json_extract(j.value,'$.source')
      FROM event_planner_runs r CROSS JOIN json_each(?2) j WHERE r.id=?1
    `).bind(id,JSON.stringify(tasks)),
  ]);
  const run=await getPlannerRun(db,planId,id);
  if (!run) throw new HttpError(409,"The event changed while planning. Refresh and generate a new proposal.");
  return run;
}

type AcceptInput = {planId:number;runId:string;taskIds:string[];actor:string};
export async function acceptPlannerRun(db:D1Database,input:AcceptInput):Promise<PlannerRun> {
  const {planId,runId,actor}=input;
  const ids=[...new Set(input.taskIds)];
  if (!ids.length || ids.length > 60) throw new HttpError(400,"Select optional tasks.");
  const run=await getPlannerRun(db,planId,runId);
  if (!run) throw new HttpError(404,"Planning run not found.");
  if (run.status==="stale") throw new HttpError(409,"The event changed. Generate a new plan.");
  const byKey=new Map(run.tasks.map(t=>[t.key,t]));
  for (const key of ids) {
    const t=byKey.get(key);
    if (!t || t.mandatory) throw new HttpError(400,"Choose optional proposals from this run only.");
    for (const dep of t.dependsOn) {
      const d=byKey.get(dep);
      if (!d || (!d.mandatory && !d.acceptedAt && !ids.includes(dep))) {
        throw new HttpError(400,`Select the prerequisite for "${t.title}" first.`);
      }
    }
  }

  // Every statement shares the same revision/status predicate. D1 executes the
  // batch serially and transactionally; an intervening edit makes all writes no-ops.
  // This also limits the batch to a constant number of statements regardless of task count.
  const active=`
    SELECT r.id AS run_id,r.plan_id,r.event_uuid,r.revision,p.title,p.event_date,p.department
    FROM event_planner_runs r JOIN event_plans p ON p.id=r.plan_id AND p.event_uuid=r.event_uuid
    WHERE r.id=?1 AND p.id=?2 AND p.workflow_revision=r.revision AND p.status='planning'
  `;
  const selection=`
    SELECT t.*, a.event_uuid,a.revision,a.plan_id
    FROM active a JOIN event_planner_tasks t ON t.run_id=a.run_id
    JOIN json_each(?3) j ON j.value=t.task_key WHERE t.mandatory=0
  `;
  const missing=`
    SELECT s.* FROM selected s WHERE NOT EXISTS(
      SELECT 1 FROM advanced_deadlines d WHERE d.workflow_event_uuid=s.event_uuid AND d.workflow_task_key=s.task_key)
  `;
  const ctes=`WITH active AS (${active}), selected AS (${selection}), missing AS (${missing})`;
  const args=[runId,planId,JSON.stringify(ids),actor];
  // Only new records are audited/notified; replay or acceptance from another run
  // links to the canonical existing task rather than creating duplicates.
  await db.batch([
    db.prepare(`${ctes}
      INSERT INTO audit_log(actor_email,action,entity,entity_id,detail)
      SELECT ?4,'accept','event_workflow',plan_id,json_object('run_id',run_id,'task_key',task_key,'department',department)
      FROM missing
    `).bind(...args),
    db.prepare(`${ctes}
      INSERT INTO notifications(member_id,kind,title,body,section)
      SELECT m.id,'plan','New event task: '||substr(t.title,1,180),'A reviewed task is assigned to your department.','plans'
      FROM missing t JOIN members m ON lower(trim(m.department))=lower(trim(t.department))
      WHERE m.active=1 AND lower(m.email)<>lower(?4)
    `).bind(...args),
    db.prepare(`WITH active AS (${active})
      INSERT INTO advanced_deadlines(title,category,due_on,department,kind,stage,created_by,workflow_event_uuid,workflow_task_key,workflow_due_original)
      SELECT a.title,'events',a.event_date,a.department,'event','planning',?3,a.event_uuid,'__event',a.event_date
      FROM active a WHERE NOT EXISTS(SELECT 1 FROM advanced_deadlines d WHERE d.workflow_event_uuid=a.event_uuid AND d.workflow_task_key='__event')
    `).bind(runId,planId,actor),
    db.prepare(`${ctes}
      INSERT INTO advanced_deadlines(title,category,due_on,department,kind,status,notes,created_by,event_id,workflow_event_uuid,workflow_task_key,workflow_due_original)
      SELECT s.title,CASE s.department WHEN 'Finance' THEN 'finance' WHEN 'Communications' THEN 'comms' WHEN 'Student Governance' THEN 'governance' ELSE 'events' END,
        s.due,s.department,'task','todo',s.help,?4,d.id,s.event_uuid,s.task_key,s.due
      FROM missing s JOIN advanced_deadlines d ON d.workflow_event_uuid=s.event_uuid AND d.workflow_task_key='__event'
    `).bind(...args),
    db.prepare(`${ctes}
      UPDATE event_planner_tasks SET
        accepted_at=COALESCE(accepted_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        accepted_by=COALESCE(accepted_by,?4),
        deadline_id=(SELECT d.id FROM selected s JOIN advanced_deadlines d ON d.workflow_event_uuid=s.event_uuid AND d.workflow_task_key=s.task_key WHERE s.task_key=event_planner_tasks.task_key)
      WHERE run_id=?1 AND task_key IN (SELECT task_key FROM selected)
    `).bind(...args),

  ]);
  const updated=await getPlannerRun(db,planId,runId);
  if (!updated || updated.status==="stale") throw new HttpError(409,"The event changed. Refresh before accepting additional tasks.");
  if (ids.some(key=>!updated.tasks.find(t=>t.key===key)?.deadlineId)) throw new HttpError(409,"Assignments could not be saved. Refresh and try again.");
  return updated;
}
