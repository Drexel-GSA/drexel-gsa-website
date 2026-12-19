import { requireAction } from "../../../../../../../server/action-guard.ts";
import { audit } from "../../../../../../../server/advanced/guard.ts";
import { budgetFor, financeLevel } from "../../../../../../../server/advanced/finance.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../../../server/advanced/http.ts";
import { int } from "../../../../../../../server/advanced/validate.ts";
import { isSpendStatus } from "../../../../../../../web/components/portal-advanced/finance-rules.ts";
import { financeFields, spendFields, type SpendRow } from "../../../../../../../server/advanced/finance-forms.ts";

async function spendOf(ctx: Parameters<Parameters<typeof portal>[0]>[0]) {
  const level = await financeLevel(ctx.env.DB, ctx.data.member, "see");
  const s = await ctx.env.DB.prepare("SELECT * FROM fin_spend WHERE id = ?1").bind(idParam(ctx)).first<SpendRow>();
  if (!s) throw new HttpError(404, "That spending entry doesn't exist.");
  await budgetFor(ctx.env.DB, s.budget_id, ctx.data.member, level, "see");
  return { level, s };
}

/**
 * PATCH: the person who asked (or anyone who can record for that budget) may change a request until Finance decides.
 * Finance may change anything: { status, pr_number, pr_date, paid_on, decision_note, budget_id, … }.
 */
export const onRequestPatch = portal(async (ctx) => {
  const { env, data, request } = ctx;
  const { level, s } = await spendOf(ctx);
  const body = await readJson(request);
  const manage = level === "manage";
  if (manage && ("status" in body || Object.keys(financeFields(body)).length)) requireAction(data,"advanced-finance","approve");
  if (!manage) {
    if (level !== "record") throw new HttpError(403, "You can only look at this budget.");
    if (s.status !== "requested") throw new HttpError(409, "Finance has already decided on this. Ask Finance to change it.");
    if (Object.keys(financeFields(body)).length || "status" in body || "budget_id" in body) throw new HttpError(403, "Only Finance approves, numbers and pays spending.");
  }
  let budgetId = s.budget_id;
  if (manage && "budget_id" in body) budgetId = (await budgetFor(env.DB, int(body, "budget_id", { min: 1, max: 1e9, required: true })!, data.member, level, "record")).id;
  const f: Record<string, unknown> = { ...(await spendFields(env.DB, body, budgetId, true)), ...(manage ? financeFields(body) : {}) };
  if (budgetId !== s.budget_id) {
    f.budget_id = budgetId;
    if (!("line_id" in body)) f.line_id = null;
  }
  if (manage && body.status !== undefined) {
    if (!isSpendStatus(body.status)) throw new HttpError(400, "Unknown status.");
    f.status = body.status;
    if (body.status !== s.status) {
      f.decided_by = body.status === "requested" ? null : data.member.email;
      f.decided_at = body.status === "requested" ? null : new Date().toISOString();
      if (body.status === "paid" && !("paid_on" in body)) f.paid_on = new Date().toISOString().slice(0, 10);
      if (body.status !== "paid" && !("paid_on" in body)) f.paid_on = null;
    }
  }
  const cols = Object.keys(f);
  if (!cols.length) throw new HttpError(400, "Nothing to change.");
  const row = await env.DB.prepare(`UPDATE fin_spend SET ${cols.map((c, i) => `${c} = ?${i + 2}`).join(", ")}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1 RETURNING *`).bind(s.id, ...Object.values(f)).first();
  await audit(env.DB, data.member.email, typeof f.status === "string" && f.status !== s.status ? String(f.status) : "update", "fin_spend", s.id, { fields: cols }).run();
  return json({ spend: row });
});

/** DELETE: Finance any time; the person who asked, while it's still a request. */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  const { level, s } = await spendOf(ctx);
  if (level !== "manage" && !(s.status === "requested" && s.requested_by === data.member.email)) throw new HttpError(403, "Only Finance, or whoever asked while it's still a request, can delete this.");
  await env.DB.batch([env.DB.prepare("DELETE FROM fin_spend WHERE id = ?1").bind(s.id), audit(env.DB, data.member.email, "delete", "fin_spend", s.id, { item: s.item, amount_cents: s.amount_cents })]);
  if (s.receipt_key && env.TRAINING) await env.TRAINING.delete(s.receipt_key);
  return json({ ok: true });
});
