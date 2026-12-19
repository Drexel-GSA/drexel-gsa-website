import { pageScope, requireScope } from "../../../../server/action-guard.ts";
/**
 * PATCH  /api/portal/plans/:id : change title, date, level, lead, purchase need, status or notes.
 * DELETE /api/portal/plans/:id : admins only (cancel with status instead to keep the record).
 */
import { audit } from "../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { canEditPlan, type Level, type Plan } from "../../../../server/event-plans.ts";
import { bool, date, int, oneOf, str } from "../../../../server/validate.ts";

export const onRequestPatch = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const p = await env.DB.prepare("SELECT * FROM event_plans WHERE id = ?1").bind(id).first<Plan & { notes: string | null; created_by: string }>();
  if (!p) throw new HttpError(404, "Not found.");
  requireScope(data,pageScope(data,"plans","edit"),{department:p.department,email:p.created_by});
  if (!canEditPlan(data.member, p)) throw new HttpError(403, "Only the running department, the lead or an admin can change this plan.");
  const body = await readJson(request, 6_000);
  const next = {
    title: str(body, "title", { max: 150 }) ?? p.title,
    event_date: date(body, "event_date") ?? p.event_date,
    level: (int(body, "level", { min: 1, max: 3 }) ?? p.level) as Level,
    lead_member_id: body.lead_member_id === null ? null : (int(body, "lead_member_id", { min: 1, max: 1e9 }) ?? p.lead_member_id),
    needs_purchase: (bool(body, "needs_purchase") ?? Boolean(p.needs_purchase)) ? 1 : 0,
    status: oneOf(body, "status", ["planning", "done", "canceled"] as const) ?? p.status,
    notes: "notes" in body ? str(body, "notes", { max: 2000 }) : p.notes,
  };
  if (next.lead_member_id && next.lead_member_id !== p.lead_member_id && !(await env.DB.prepare("SELECT id FROM members WHERE id = ?1 AND active = 1").bind(next.lead_member_id).first())) {
    throw new HttpError(404, "That lead isn't on the roster.");
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE event_plans SET title = ?1, event_date = ?2, level = ?3, lead_member_id = ?4, needs_purchase = ?5, status = ?6, notes = ?7, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?8")
      .bind(next.title, next.event_date, next.level, next.lead_member_id, next.needs_purchase, next.status, next.notes, id),
    audit(env.DB, data.member.email, "update", "event_plan", id, { status: next.status, event_date: next.event_date, level: next.level }),
  ]);
  return json({ ok: true });
});

export const onRequestDelete = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, data } = ctx;
  requireAdmin(data.member);
  const target = await env.DB.prepare("SELECT department,created_by FROM event_plans WHERE id=?1").bind(id).first<{department:string;created_by:string}>();
  if (!target) throw new HttpError(404,"Not found.");
  requireScope(data,pageScope(data,"plans","manage"),{department:target.department,email:target.created_by});
  const r = await env.DB.prepare("DELETE FROM event_plans WHERE id = ?1").bind(id).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found.");
  await env.DB.batch([env.DB.prepare("DELETE FROM event_plan_steps WHERE plan_id = ?1").bind(id), audit(env.DB, data.member.email, "delete", "event_plan", id)]);
  return json({ ok: true });
});
