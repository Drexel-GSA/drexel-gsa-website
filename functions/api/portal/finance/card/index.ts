/**
 * POST /api/portal/finance/card : { starts_at, due_at, purpose, purchase_id? } books the SORC card.
 * Slots can't overlap and last at most 72 hours. Booking for someone else: Finance or admins only.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { cardHeldUntil, isFinance, MAX_BOOKING_HOURS, overlaps } from "../../../../../server/finance.ts";
import { notifyWhere } from "../../../../../server/notify.ts";
import { int, str } from "../../../../../server/validate.ts";

const iso = (v: unknown, field: string) => {
  if (typeof v !== "string" || !Number.isFinite(Date.parse(v))) throw new HttpError(400, `Pick the ${field}.`);
  return new Date(v).toISOString();
};

export const onRequestPost = portal(async ({ env, request, data }) => {
  const m = data.member;
  const body = await readJson(request, 2_000);
  const starts = iso(body.starts_at, "pick-up time");
  const due = iso(body.due_at, "return time");
  if (Date.parse(due) <= Date.parse(starts)) throw new HttpError(400, "The return time must be after pick-up.");
  if (Date.parse(due) - Date.parse(starts) > MAX_BOOKING_HOURS * 3_600_000) throw new HttpError(400, `Book the card for ${MAX_BOOKING_HOURS} hours at most.`);
  if (Date.parse(starts) < Date.now() - 3_600_000) throw new HttpError(400, "Pick-up can't be in the past.");
  const purpose = str(body, "purpose", { max: 200, required: true })!;
  const forId = int(body, "member_id", { min: 1, max: 1e9 }) ?? m.id;
  if (forId !== m.id && !isFinance(m)) throw new HttpError(403, "You can book the card for yourself.");
  const purchaseId = int(body, "purchase_id", { min: 1, max: 1e9 });
  const open = await env.DB.prepare("SELECT starts_at, due_at, returned_at FROM card_bookings WHERE canceled = 0 AND (returned_at IS NULL OR returned_at > ?1)").bind(starts).all<{ starts_at: string; due_at: string; returned_at: string | null }>();
  if (open.results.some((b) => overlaps(starts, due, b.starts_at, cardHeldUntil(b)))) {
    throw new HttpError(409, "The card is booked or still out at that time. Pick another slot.");
  }
  const r = await env.DB.prepare("INSERT INTO card_bookings (member_id, purchase_id, purpose, starts_at, due_at, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING id")
    .bind(forId, purchaseId, purpose, starts, due, m.email).first<{ id: number }>();
  await env.DB.batch([
    audit(env.DB, m.email, "book_card", "card_booking", r!.id, { starts, due }),
    notifyWhere(env.DB, "department = 'Finance'", [], m.email, { kind: "card", title: "SORC card booked", body: `${m.name}: ${purpose}`, section: "finance" }),
  ]);
  return json({ id: r!.id }, 201);
});
