import { pageScope, requireScope } from "../../../../../server/action-guard.ts";
/**
 * POST /api/portal/plans/:id/steps : { step, state: "todo"|"done"|"na", link?, note? }
 * The step's owning department (e.g. Student Life for the DragonLink form), the lead for the
 * running department's steps, or an admin. Links must be https.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import { canTick, ownerOf, stepsFor, type Plan } from "../../../../../server/event-plans.ts";
import { notifyWhere } from "../../../../../server/notify.ts";
import { oneOf, str } from "../../../../../server/validate.ts";

export const onRequestPost = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const p = await env.DB.prepare("SELECT * FROM event_plans WHERE id = ?1").bind(id).first<Plan & {created_by:string}>();
  if (!p) throw new HttpError(404, "Not found.");
  const body = await readJson(request, 3_000);
  const def = stepsFor(p).find((s) => s.key === body.step);
  if (!def) throw new HttpError(400, "Unknown step.");
  // This is a step mutation, not a mutation of the host department's plan.
  // Fixed-owner steps belong to their designated department. Do not treat the
  // event creator/lead as the owner of another department's step.
  requireScope(data,pageScope(data,"plans","edit"),{
    department:ownerOf(def,p),
    ...(def.owner === "plan" ? {email:p.created_by, memberId:p.lead_member_id} : {}),
  });
  if (!canTick(data.member, p, def)) throw new HttpError(403, `This step belongs to ${def.owner === "plan" ? p.department : def.owner}.`);
  const state = oneOf(body, "state", ["todo", "done", "na"] as const, true)!;
  const link = str(body, "link", { max: 500 });
  if (link && !/^https:\/\/[^\s"<>]+$/i.test(link)) throw new HttpError(400, "Links must start with https://.");
  const note = str(body, "note", { max: 500 });
  const done = state !== "todo";
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO event_plan_steps (plan_id, step, state, link, note, done_by, done_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT (plan_id, step) DO UPDATE SET state = ?3, link = ?4, note = ?5, done_by = ?6, done_at = ?7`,
    ).bind(id, def.key, state, link, note, done ? data.member.email : null, done ? new Date().toISOString() : null),
    audit(env.DB, data.member.email, `step_${state}`, "event_plan", id, { step: def.key }),
    ...(state === "done" && p.lead_member_id && p.lead_member_id !== data.member.id
      ? [notifyWhere(env.DB, "id = ?1", [p.lead_member_id], data.member.email, { kind: "plan", title: `${p.title}: ${def.title}`, body: `${data.member.name} marked it done.`, section: "plans" })]
      : []),
  ]);
  return json({ ok: true });
});
