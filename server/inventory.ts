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
