/** Event-scoped planning. No external side effects from AI; human review is required. */
import { pageScope, requireScope } from "../../../../../server/action-guard.ts";
import { canEditPlan, readLead, SL_LEAD_KEY } from "../../../../../server/event-plans.ts";
import { planEventSwarm, readSwarmHints } from "../../../../../server/event-swarm.ts";
import { acceptPlannerRun, getPlannerRun, getWorkflowEvent, savePlannerRun } from "../../../../../server/event-workflow-store.ts";
import { overLimit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import type { PortalContext } from "../../../../../server/types.ts";

const enabled = (ctx: PortalContext) => ctx.data.access?.flags.EVENT_SWARM_ENABLED === true;
const aiAvailable = (ctx: PortalContext) => enabled(ctx) && ctx.data.access?.flags.EVENT_SWARM_AI_ENABLED === true && !!ctx.env.AI;
async function permittedEvent(ctx: PortalContext, edit: boolean) {
  const plan = await getWorkflowEvent(ctx.env.DB, idParam(ctx));
  if (!plan) throw new HttpError(404, "Event plan not found.");
  requireScope(ctx.data, pageScope(ctx.data, "plans", edit ? "edit" : "view"), {
    department: plan.department, email: plan.created_by,
  });
  // Cross-department collaborators only see their individual task rows, not the full planning context.
  if (!canEditPlan(ctx.data.member, plan)) throw new HttpError(403, "Only the event host, lead or authorized admin can review this planner.");
  return plan;
}

type Run = NonNullable<Awaited<ReturnType<typeof getPlannerRun>>>;
function present(run: Run | null) {
  return run ? {
    ...run,
    agents: run.agents.map(agent => ({ ...agent, status: agent.state })),
    tasks: run.tasks.map(task => ({ ...task, id: task.key, accepted: !!task.acceptedAt })),
  } : null;
}

export const onRequestGet = portal(async ctx => {
  if (!enabled(ctx)) return json({ enabled: false, aiAvailable: false, run: null });
  const plan = await permittedEvent(ctx, false);
  return json({ enabled: true, aiAvailable: aiAvailable(ctx), revision: plan.workflow_revision, run: present(await getPlannerRun(ctx.env.DB, plan.id)) });
});

export const onRequestPost = portal(async ctx => {
  if (!enabled(ctx)) throw new HttpError(403, "Event workflow planning is disabled by your super admin.");
  const { env, data, request } = ctx;
  const plan = await permittedEvent(ctx, true);
  if (plan.status !== "planning") throw new HttpError(409, "Only active event plans can be changed.");
  const body = await readJson(request, 8_000);
  if (body.action === "plan") {
    if (await overLimit(env.DB, `event-swarm:member:${data.member.id}`, 300, 3)) throw new HttpError(429, "Please wait a few minutes before generating another plan.");
    const hints = readSwarmHints(body.hints);
    if (!hints) throw new HttpError(400, "Invalid structured planning requirements.");
    const setting = await env.DB.prepare("SELECT value FROM settings WHERE key=?1").bind(SL_LEAD_KEY).first<{value:string}>();
    // Global budget guard as well as a per-user guard. If exhausted, use templates.
    const useAi = aiAvailable(ctx) && !(await overLimit(env.DB, "event-swarm:ai-global", 3600, 12));
    const result = await planEventSwarm(plan, readLead(setting?.value), { ai: useAi ? env.AI : undefined, model: env.EVENT_SWARM_MODEL, hints });
    const run = await savePlannerRun(env.DB, { planId: plan.id, revision: plan.workflow_revision, context: { ...result.context, warnings: result.warnings }, agentResults: result.agents, tasks: result.tasks, actor: data.member.email, mode: result.mode });
    return json({ run: present(run), revision: plan.workflow_revision });
  }
  if (body.action === "accept") {
    if (typeof body.runId !== "string" || body.runId.length > 80 || !Array.isArray(body.taskIds) ||
      body.taskIds.length < 1 || body.taskIds.length > 60 ||
      !body.taskIds.every(id => typeof id === "string" && id.length > 0 && id.length <= 100)) {
      throw new HttpError(400, "Select valid proposed tasks.");
    }
    const taskIds = [...new Set(body.taskIds as string[])];
    const existing = await getPlannerRun(env.DB, plan.id, body.runId);
    if (!existing) throw new HttpError(404, "Planning run not found.");
    const setting = await env.DB.prepare("SELECT value FROM settings WHERE key=?1").bind(SL_LEAD_KEY).first<{value:string}>();
    if (existing.context.slLeadDays !== readLead(setting?.value)[plan.level]) throw new HttpError(409, "Policy lead times changed. Regenerate the plan before assigning.");
    const run = await acceptPlannerRun(env.DB, { planId: plan.id, runId: body.runId, taskIds, actor: data.member.email });
    return json({ run: present(run), revision: plan.workflow_revision });
  }
  throw new HttpError(400, "Choose a planning action.");
});
