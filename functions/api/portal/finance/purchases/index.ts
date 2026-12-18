/** POST /api/portal/finance/purchases : { title, amount, vendor?, method?, needed_by?, plan_id?, cosponsor?, notes?, department? } */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { fiscalYear, isFinance, money } from "../../../../../server/finance.ts";
import { today } from "../../../../../server/event-plans.ts";
import { notifyWhere } from "../../../../../server/notify.ts";
import { bool, cents, date, int, oneOf, str } from "../../../../../server/validate.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  const m = data.member;
  const body = await readJson(request, 6_000);
  const department = str(body, "department", { max: 80 }) ?? m.department ?? "";
  if (!department) throw new HttpError(400, "Pick the department.");
  if (!isFinance(m) && department !== m.department) throw new HttpError(403, "You can request purchases for your own department.");
  const title = str(body, "title", { max: 150, required: true })!;
  const amount = cents(body, "amount", 50_000);
  if (!amount) throw new HttpError(400, "Enter the estimated amount.");
  const neededBy = date(body, "needed_by");
  const planId = int(body, "plan_id", { min: 1, max: 1e9 });
  if (planId && !(await env.DB.prepare("SELECT id FROM event_plans WHERE id = ?1").bind(planId).first())) throw new HttpError(404, "That event plan wasn't found.");
  const notes = str(body, "notes", { max: 1500 });
  if (notes && /\b\d{13,19}\b/.test(notes.replace(/[\s-]/g, ""))) throw new HttpError(400, "That looks like a card number. Never put card details in the portal.");
  const r = await env.DB.prepare(
    `INSERT INTO purchases (fiscal_year, department, title, vendor, amount_cents, method, plan_id, cosponsor, needed_by, notes, requested_by)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11) RETURNING id`,
  ).bind(fiscalYear(neededBy ?? today()), department, title, str(body, "vendor", { max: 120 }), amount, oneOf(body, "method", ["tbd", "pr", "po", "card"] as const) ?? "tbd", planId, bool(body, "cosponsor") ? 1 : 0, neededBy, notes, m.id).first<{ id: number }>();
  const id = r!.id;
  await env.DB.batch([
    audit(env.DB, m.email, "create", "purchase", id, { department, amount }),
    notifyWhere(env.DB, "department = 'Finance' OR role = 'admin'", [], m.email, { kind: "purchase", title: `Purchase request: ${title}`, body: `${department} asked for ${money(amount)}${neededBy ? ` by ${neededBy}` : ""}.`, section: "finance" }),
  ]);
  return json({ id }, 201);
});
