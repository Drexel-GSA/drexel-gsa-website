/**
 * Inventory rules. Student Life manages the stock (with admins); anyone on the board can borrow equipment for
 * themselves or log supplies used for an event. Equipment out past its due date is overdue, shows on the
 * dashboard, and blocks the borrower's offboarding until it comes back.
 */
import type { D1Database, Member } from "./types.ts";

export const MANAGER_DEPARTMENT = "Student Life";
export const MAX_LOAN_DAYS = 30;
export const isManager = (m: Member) => m.role === "admin" || m.department === MANAGER_DEPARTMENT;

export type Item = { id: number; kind: "equipment" | "supply"; quantity: number; low_at: number | null; condition: string };

/** How many are free to borrow right now (equipment) or on hand (supplies). */
export function available(item: Item, outQty: number): number {
  if (item.condition === "retired") return 0;
  return item.kind === "equipment" ? Math.max(0, item.quantity - outQty) : item.quantity;
}

export const isLow = (item: Item) => item.kind === "supply" && item.low_at != null && item.quantity <= item.low_at;
export const isOverdue = (dueOn: string, returnedAt: string | null, today: string) => !returnedAt && dueOn < today;

/** Open checkouts for a member; offboarding is blocked while any remain. */
export async function openLoans(db: D1Database, memberId: number): Promise<{ name: string; quantity: number; due_on: string }[]> {
  const r = await db
    .prepare("SELECT i.name, c.quantity, c.due_on FROM inventory_checkouts c JOIN inventory_items i ON i.id = c.item_id WHERE c.member_id = ?1 AND c.returned_at IS NULL ORDER BY c.due_on")
    .bind(memberId)
    .all<{ name: string; quantity: number; due_on: string }>();
  return r.results;
}

// ---- GSA Lounge and requests from other orgs ---------------------------------------------------------

export const LOUNGE_MAX_HOURS = 12;
export const ORG_LOAN_MAX_DAYS = 14;
export const ORG_REQUEST_LEAD_DAYS = 3;

/** "2027-01-15T17:00" as seen in Philadelphia -> ISO instant (handles daylight saving). */
export function easternToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const guess = new Date(`${local}:00Z`);
  if (Number.isNaN(guess.getTime())) return null;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(guess)
      .map((x) => [x.type, x.value]),
  );
  const seen = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess.getTime() - (seen - guess.getTime())).toISOString();
}

/** Bookings that clash with [start, end). */
export const clashes = <T extends { starts_at: string; ends_at: string }>(start: string, end: string, bookings: T[]): T[] =>
  bookings.filter((b) => Date.parse(start) < Date.parse(b.ends_at) && Date.parse(b.starts_at) < Date.parse(end));

export type OrgItem = { item_id: number; qty: number };
export function parseItems(v: unknown): OrgItem[] {
  if (!Array.isArray(v)) return [];
  const out = new Map<number, number>();
  for (const x of v.slice(0, 20)) {
    const id = Number((x as OrgItem)?.item_id);
    const qty = Number((x as OrgItem)?.qty);
    if (Number.isInteger(id) && id > 0 && Number.isInteger(qty) && qty > 0 && qty <= 100) out.set(id, (out.get(id) ?? 0) + qty);
  }
  return [...out].map(([item_id, qty]) => ({ item_id, qty }));
}
