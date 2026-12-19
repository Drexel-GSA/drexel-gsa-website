import { pageScope, scopeMatches, requireScope } from "../../../../server/action-guard.ts";
/**
 * GET  /api/portal/plans : every event plan with its steps, owners and due dates, plus the SL lead-time setting.
 * POST /api/portal/plans : { title, event_date, level, department?, lead_member_id?, needs_purchase?, site_event_id?, notes? }
 * Anyone on the board can start a plan for their own department; admins for any department.
 */
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { readLead, schedule, today, SL_LEAD_KEY, type Level, type Plan, type StepState } from "../../../../server/event-plans.ts";
import { notifyWhere } from "../../../../server/notify.ts";
import { bool, date, int, str } from "../../../../server/validate.ts";

export const onRequestGet = portal(async ({ env, data }) => {
  const scope = pageScope(data,"plans");
  const [plans, steps, setting, members] = await Promise.all([
    env.DB.prepare("SELECT * FROM event_plans ORDER BY (status = 'planning') DESC, event_date ASC LIMIT 300").all<Plan & { notes: string | null; site_event_id: string | null; created_by: string }>(),
    env.DB.prepare("SELECT * FROM event_plan_steps").all<StepState & { plan_id: number }>(),
    env.DB.prepare("SELECT value FROM settings WHERE key = ?1").bind(SL_LEAD_KEY).first<{ value: string }>(),
    env.DB.prepare("SELECT id, name, department FROM members WHERE active = 1 ORDER BY name").all<{ id: number; name: string; department: string | null }>(),
  ]);
  const lead = readLead(setting?.value);
  const t = today();
  const byPlan = new Map<number, StepState[]>();
  for (const s of steps.results) byPlan.set(s.plan_id, [...(byPlan.get(s.plan_id) ?? []), s]);
  const names = new Map(members.results.map((m) => [m.id, m.name]));
  return json({
    today: t,
    slLead: lead,
    leadConfirmed: Boolean(setting),
    members: members.results.filter(m=>scopeMatches(data,scope,{department:m.department,memberId:m.id})),
    plans: plans.results.filter(p=>scopeMatches(data,scope,{department:p.department,email:p.created_by})).map((p) => ({ ...p, lead_name: p.lead_member_id ? (names.get(p.lead_member_id) ?? null) : null, steps: schedule(p, byPlan.get(p.id) ?? [], lead, t) })),
  });
});

export const onRequestPost = portal(async ({ env, request, data }) => {
  const body = await readJson(request, 6_000);
  const m = data.member;
  const title = str(body, "title", { max: 150, required: true })!;
  const eventDate = date(body, "event_date", true)!;
  const level = int(body, "level", { min: 1, max: 3, required: true })! as Level;
  const department = str(body, "department", { max: 80 }) ?? m.department ?? "";
  if (!department) throw new HttpError(400, "Pick the department running the event.");
  requireScope(data,pageScope(data,"plans","create"),{department,email:m.email});
  if (m.role !== "admin" && department !== m.department) throw new HttpError(403, "You can start plans for your own department. Ask an admin for others.");
  const leadId = int(body, "lead_member_id", { min: 1, max: 1e9 });
  if (leadId && !(await env.DB.prepare("SELECT id FROM members WHERE id = ?1 AND active = 1").bind(leadId).first())) throw new HttpError(404, "That lead isn't on the roster.");
  const needsPurchase = bool(body, "needs_purchase") ?? true;
  const siteEvent = str(body, "site_event_id", { max: 120 });
  const notes = str(body, "notes", { max: 2000 });

  const r = await env.DB.prepare(
    "INSERT INTO event_plans (title, event_date, level, department, lead_member_id, needs_purchase, site_event_id, notes, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING id",
  ).bind(title, eventDate, level, department, leadId ?? m.id, needsPurchase ? 1 : 0, siteEvent, notes, m.email).first<{ id: number }>();
  const id = r!.id;
  const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${eventDate}T12:00:00Z`));
  await env.DB.batch([
    audit(env.DB, m.email, "create", "event_plan", id, { title, eventDate, level, department }),
    notifyWhere(env.DB, "department = 'Student Life'", [], m.email, { kind: "plan", title: `New event to submit in DragonLink: ${title}`, body: `${department} is planning ${title} on ${when} (level ${level}). The event form deadline is on the plan.`, section: "plans" }),
    ...(needsPurchase ? [notifyWhere(env.DB, "department = 'Finance'", [], m.email, { kind: "plan", title: `Purchase request coming: ${title}`, body: `${department} is planning ${title} on ${when}.`, section: "plans" })] : []),
    ...(leadId && leadId !== m.id ? [notifyWhere(env.DB, "id = ?1", [leadId], m.email, { kind: "plan", title: `You're leading ${title}`, body: `${m.name} added you as the lead.`, section: "plans" })] : []),
  ]);
  return json({ id }, 201);
});
