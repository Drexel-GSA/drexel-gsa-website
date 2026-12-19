import { audit } from "../../../../../../server/advanced/guard.ts";
import { budgetFor, financeLevel } from "../../../../../../server/advanced/finance.ts";
import { HttpError, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { int } from "../../../../../../server/advanced/validate.ts";
import { isSpendStatus } from "../../../../../../web/components/portal-advanced/finance-rules.ts";
import { financeFields, spendFields } from "../../../../../../server/advanced/finance-forms.ts";

const today = () => new Date().toISOString().slice(0, 10);

/**
 * POST { budget_id, item, amount, kind?, vendor?, line_id?, event_id?, event_date?, notes? }: asks Finance for spending.
 * Finance may record it already approved or paid ({ status, pr_number, pr_date, paid_on }).
 */
export const onRequestPost = portal(async ({ env, request, data }) => {
  const level = await financeLevel(env.DB, data.member, "record");
  const body = await readJson(request);
  const b = await budgetFor(env.DB, int(body, "budget_id", { min: 1, max: 1e9, required: true })!, data.member, level, "record");
  const f: Record<string, unknown> = await spendFields(env.DB, body, b.id, false);
  let status = "requested";
  if (body.status !== undefined && body.status !== "requested") {
    if (level !== "manage") throw new HttpError(403, "Only Finance can record spending as approved or paid.");
    if (!isSpendStatus(body.status)) throw new HttpError(400, "Unknown status.");
    status = body.status;
    Object.assign(f, financeFields(body), { decided_by: data.member.email, decided_at: new Date().toISOString() });
    if (status === "paid" && !f.paid_on) f.paid_on = today();
  }
  const cols = Object.keys(f);
  const row = await env.DB.prepare(`INSERT INTO fin_spend (budget_id, status, requested_by, ${cols.join(", ")}) VALUES (?1, ?2, ?3, ${cols.map((_, i) => `?${i + 4}`).join(", ")}) RETURNING *`)
    .bind(b.id, status, data.member.email, ...Object.values(f))
    .first<{ id: number }>();
  await audit(env.DB, data.member.email, status === "requested" ? "request" : "record", "fin_spend", row!.id, { budget: b.name, amount_cents: f.amount_cents }).run();
  return json({ spend: row }, 201);
});
