import { requireAction } from "../../../../../server/action-guard.ts";
/**
 * PATCH /api/portal/finance/purchases/:id : { status?, actual?, method?, finance_note?, receipt_checks? }
 * Finance and admins can change anything; the requester can cancel a new request and report purchased / receipts in.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import { canMove, isFinance, LABEL, RECEIPT_CHECKS, STATUSES, type Status } from "../../../../../server/finance.ts";
import { notifyWhere } from "../../../../../server/notify.ts";
import { cents, oneOf, str } from "../../../../../server/validate.ts";

type Row = { id: number; title: string; department: string; status: Status; requested_by: number; receipt_checks: string | null };

export const onRequestPatch = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const m = data.member;
  const p = await env.DB.prepare("SELECT id, title, department, status, requested_by, receipt_checks FROM purchases WHERE id = ?1").bind(id).first<Row>();
  if (!p || !(isFinance(m) || m.department === p.department)) throw new HttpError(404, "Not found.");
  const body = await readJson(request, 3_000);
  const to = oneOf(body, "status", STATUSES);
  if (to && to !== p.status && !canMove(m, p, to)) throw new HttpError(403, "Finance moves requests along. You can cancel a new request, or report it purchased and receipts in.");
  const fin = isFinance(m);
  if (fin && ((to && to!==p.status && ["approved","declined","reconciled"].includes(to)) || body.finance_note!==undefined || body.actual!==undefined || body.method!==undefined)) requireAction(data,"finance","approve");
  if (!fin && (body.actual !== undefined || body.method !== undefined || body.finance_note !== undefined)) throw new HttpError(403, "Only Finance can change amounts and the payment method.");
  let checks = p.receipt_checks ? (JSON.parse(p.receipt_checks) as Record<string, boolean>) : {};
  if (body.receipt_checks && typeof body.receipt_checks === "object") {
    if (!fin && m.id !== p.requested_by) throw new HttpError(403, "Only the requester or Finance can tick receipts.");
    const given = body.receipt_checks as Record<string, unknown>;
    checks = Object.fromEntries(RECEIPT_CHECKS.map((c) => [c.key, typeof given[c.key] === "boolean" ? (given[c.key] as boolean) : Boolean(checks[c.key])]));
  }
  const status = to ?? p.status;
  if (status === "reconciled" && !RECEIPT_CHECKS.every((c) => checks[c.key])) throw new HttpError(400, "Tick all three receipt checks before reconciling.");
  const actual = fin ? cents(body, "actual", 50_000) : null;
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE purchases SET status = ?1, receipt_checks = ?2,
         actual_cents = COALESCE(?3, actual_cents), method = COALESCE(?4, method), finance_note = CASE WHEN ?5 THEN ?6 ELSE finance_note END,
         updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?7`,
    ).bind(status, JSON.stringify(checks), actual, fin ? oneOf(body, "method", ["tbd", "pr", "po", "card"] as const) : null, fin && "finance_note" in body ? 1 : 0, fin ? str(body, "finance_note", { max: 500 }) : null, id),
    audit(env.DB, m.email, to && to !== p.status ? `status_${to}` : "update", "purchase", id),
    ...(to && to !== p.status && m.id !== p.requested_by
      ? [notifyWhere(env.DB, "id = ?1", [p.requested_by], m.email, { kind: "purchase", title: `${p.title}: ${LABEL[to]}`, body: `${m.name} moved your purchase request to ${LABEL[to]}.`, section: "finance" })]
      : []),
    ...(to && to !== p.status && !fin
      ? [notifyWhere(env.DB, "department = 'Finance'", [], m.email, { kind: "purchase", title: `${p.title}: ${LABEL[to]}`, body: `${m.name} marked it ${LABEL[to]}.`, section: "finance" })]
      : []),
  ]);
  return json({ ok: true });
});
