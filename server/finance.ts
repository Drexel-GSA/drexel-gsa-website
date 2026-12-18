/**
 * Finance rules, from the GSA plan and Org Design guide:
 * - Purchase requests go to Finance; the VP Finance approves, a PR or PO goes into the university system,
 *   or the SORC card is booked. Receipts go to the VP Finance by the approved channel: the portal only gets ticks.
 * - The SORC card is checked out in slots; late returns cost $25 a day.
 * - Budget against spend per department per fiscal year (July to June), with alerts at 75% and 90%.
 * - Finance and admins see every amount; other members see their own department only.
 */
import type { Member } from "./types.ts";

export const STATUSES = ["submitted", "approved", "ordered", "purchased", "receipts_in", "reconciled", "declined", "canceled"] as const;
export type Status = (typeof STATUSES)[number];
export const LABEL: Record<Status, string> = {
  submitted: "Submitted",
  approved: "Approved",
  ordered: "PR/PO entered",
  purchased: "Purchased",
  receipts_in: "Receipts in",
  reconciled: "Reconciled",
  declined: "Declined",
  canceled: "Canceled",
};
export const RECEIPT_CHECKS = [
  { key: "itemized", label: "Itemized receipt (not just a card slip)" },
  { key: "sent", label: "Sent to the VP Finance by the approved channel" },
  { key: "matches", label: "Total matches what was approved" },
] as const;

export const LATE_FEE_CENTS = 2500;
export const MAX_BOOKING_HOURS = 72;
const DAY = 86_400_000;

export const isFinance = (m: Member) => m.role === "admin" || m.department === "Finance";
export const canSee = (m: Member, department: string) => isFinance(m) || m.department === department;

/** Drexel's fiscal year runs July to June: 2026-12-18 -> "2026-27". */
export function fiscalYear(ymd: string): string {
  const y = +ymd.slice(0, 4);
  const start = +ymd.slice(5, 7) >= 7 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Who may move a purchase to a status. Finance and admins move it anywhere; the requester can cancel
 *  while it is only submitted, and can report "purchased" and "receipts in" after approval. */
export function canMove(m: Member, p: { requested_by: number; status: Status }, to: Status): boolean {
  if (isFinance(m)) return true;
  if (m.id !== p.requested_by) return false;
  if (to === "canceled") return p.status === "submitted";
  if (to === "purchased") return p.status === "approved" || p.status === "ordered";
  if (to === "receipts_in") return p.status === "purchased";
  return false;
}

/** Money that counts against a budget: spent (bought) and committed (approved, not yet bought). */
export function budgetUse(rows: { status: Status; amount_cents: number; actual_cents: number | null }[], allocated: number) {
  let spent = 0;
  let committed = 0;
  for (const r of rows) {
    if (r.status === "purchased" || r.status === "receipts_in" || r.status === "reconciled") spent += r.actual_cents ?? r.amount_cents;
    else if (r.status === "approved" || r.status === "ordered") committed += r.amount_cents;
  }
  const used = allocated > 0 ? (spent + committed) / allocated : 0;
  return { spent, committed, allocated, left: allocated - spent - committed, used, alert: allocated > 0 ? (used >= 0.9 ? "90" : used >= 0.75 ? "75" : null) : null };
}

/** $25 for each started day past the due time; counts until the card comes back. */
export function lateFee(dueAt: string, returnedAt: string | null, now = new Date()): { days: number; cents: number } {
  const end = returnedAt ? Date.parse(returnedAt) : now.getTime();
  const over = end - Date.parse(dueAt);
  if (!(over > 0)) return { days: 0, cents: 0 };
  const days = Math.ceil(over / DAY);
  return { days, cents: days * LATE_FEE_CENTS };
}

/** When a booking stops holding the card: when it came back; if it is out and overdue, not until it returns. */
export function cardHeldUntil(b: { due_at: string; returned_at: string | null }, now = new Date()): string {
  if (b.returned_at) return b.returned_at;
  return Date.parse(b.due_at) < now.getTime() ? "9999-12-31T00:00:00.000Z" : b.due_at;
}

/** True if [a1, a2) overlaps [b1, b2). */
export const overlaps = (a1: string, a2: string, b1: string, b2: string) => Date.parse(a1) < Date.parse(b2) && Date.parse(b1) < Date.parse(a2);

export const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
