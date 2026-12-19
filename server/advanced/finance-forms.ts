/** Reading budget lines and spending entries from request bodies. */
import { moneyField } from "./finance.ts";
import { HttpError } from "./http.ts";
import type { D1Database } from "./types.ts";
import { date, int, oneOf, str } from "./validate.ts";
import { LINE_CATEGORIES, QUARTERS, SPEND_KINDS } from "../../web/components/portal-advanced/finance-rules.ts";

/** The fields of a budget line in the body. `manage` decides whether the approved amount may be set. */
export async function lineFields(db: D1Database, body: Record<string, unknown>, manage: boolean, partial: boolean) {
  const out: Record<string, unknown> = {};
  const has = (k: string) => !partial || k in body;
  if (has("name")) out.name = str(body, "name", { max: 120, required: true });
  if (has("category")) out.category = oneOf(body, "category", LINE_CATEGORIES);
  if (has("quarter")) out.quarter = oneOf(body, "quarter", QUARTERS);
  if (has("open_to_all")) out.open_to_all = body.open_to_all === true ? 1 : body.open_to_all === false ? 0 : null;
  if (has("attendance")) out.attendance = int(body, "attendance", { min: 0, max: 100_000 });
  if (has("expected")) out.expected_cents = moneyField(body, "expected");
  if (has("notes")) out.notes = str(body, "notes", { max: 1000 });
  if ("approved" in body) {
    if (!manage) throw new HttpError(403, "Only Finance sets the approved amount.");
    out.approved_cents = moneyField(body, "approved");
  }
  if (has("event_id")) out.event_id = await eventField(db, body);
  return out;
}

async function eventField(db: D1Database, body: Record<string, unknown>) {
  const ev = int(body, "event_id", { min: 1, max: 1e9 });
  if (ev && !(await db.prepare("SELECT id FROM advanced_deadlines WHERE id = ?1").bind(ev).first())) throw new HttpError(400, "That calendar event doesn't exist.");
  return ev;
}

export type SpendRow = { id: number; budget_id: number; line_id: number | null; status: string; requested_by: string; receipt_key: string | null; amount_cents: number; item: string };

/** The parts of a spending entry anyone who may request can fill in. */
export async function spendFields(db: D1Database, body: Record<string, unknown>, budgetId: number, partial: boolean) {
  const out: Record<string, unknown> = {};
  const has = (k: string) => !partial || k in body;
  if (has("item")) out.item = str(body, "item", { max: 200, required: true });
  if (has("amount")) out.amount_cents = moneyField(body, "amount", { required: true, max: 200_000 });
  if (has("kind")) out.kind = oneOf(body, "kind", SPEND_KINDS);
  if (has("vendor")) out.vendor = str(body, "vendor", { max: 120 });
  if (has("event_date")) out.event_date = date(body, "event_date");
  if (has("notes")) out.notes = str(body, "notes", { max: 2000 });
  if (has("line_id")) {
    const l = int(body, "line_id", { min: 1, max: 1e9 });
    if (l && !(await db.prepare("SELECT id FROM fin_lines WHERE id = ?1 AND budget_id = ?2").bind(l, budgetId).first())) throw new HttpError(400, "That budget line belongs to a different budget.");
    out.line_id = l;
  }
  if (has("event_id")) out.event_id = await eventField(db, body);
  return out;
}

/** The parts only Finance fills in. */
export function financeFields(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  if ("pr_number" in body) out.pr_number = str(body, "pr_number", { max: 40 });
  if ("pr_date" in body) out.pr_date = date(body, "pr_date");
  if ("paid_on" in body) out.paid_on = date(body, "paid_on");
  if ("decision_note" in body) out.decision_note = str(body, "decision_note", { max: 1000 });
  return out;
}
