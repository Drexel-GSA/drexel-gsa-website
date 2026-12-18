/**
 * GET /api/portal/finance?fy=2026-27 : purchases, budgets, card bookings.
 * Finance and admins see everything; other members see their own department's purchases and budget,
 * and the card calendar (times and who has it, no amounts).
 */
import { json, portal } from "../../../../server/http.ts";
import { budgetUse, canSee, fiscalYear, isFinance, lateFee, type Status } from "../../../../server/finance.ts";
import { today } from "../../../../server/event-plans.ts";

type Purchase = { id: number; fiscal_year: string; department: string; title: string; vendor: string | null; amount_cents: number; actual_cents: number | null; method: string; plan_id: number | null; cosponsor: number; needed_by: string | null; status: Status; receipt_checks: string | null; notes: string | null; finance_note: string | null; requested_by: number; requester: string | null; created_at: string; updated_at: string };
type Booking = { id: number; member_id: number; member_name: string | null; purchase_id: number | null; purpose: string; starts_at: string; due_at: string; returned_at: string | null; canceled: number };

export const onRequestGet = portal(async ({ env, request, data }) => {
  const m = data.member;
  const fyParam = new URL(request.url).searchParams.get("fy") ?? "";
  const fy = /^\d{4}-\d{2}$/.test(fyParam) ? fyParam : fiscalYear(today());
  const all = isFinance(m);
  const [purchases, budgets, bookings, plans] = await Promise.all([
    env.DB.prepare(`SELECT p.*, mb.name AS requester FROM purchases p LEFT JOIN members mb ON mb.id = p.requested_by WHERE p.fiscal_year = ?1 ${all ? "" : "AND p.department = ?2"} ORDER BY p.created_at DESC LIMIT 500`)
      .bind(...(all ? [fy] : [fy, m.department ?? ""])).all<Purchase>(),
    env.DB.prepare(`SELECT department, allocated_cents FROM budgets WHERE fiscal_year = ?1 ${all ? "" : "AND department = ?2"}`).bind(...(all ? [fy] : [fy, m.department ?? ""])).all<{ department: string; allocated_cents: number }>(),
    env.DB.prepare(`SELECT b.id, b.member_id, mb.name AS member_name, b.purchase_id, b.purpose, b.starts_at, b.due_at, b.returned_at, b.canceled FROM card_bookings b LEFT JOIN members mb ON mb.id = b.member_id
       WHERE b.canceled = 0 AND (b.returned_at IS NULL OR b.due_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-60 days')) ORDER BY b.starts_at DESC LIMIT 200`).all<Booking>(),
    env.DB.prepare("SELECT id, title, event_date, department FROM event_plans WHERE status = 'planning' ORDER BY event_date").all<{ id: number; title: string; event_date: string; department: string }>(),
  ]);
  const depts = new Set([...budgets.results.map((b) => b.department), ...purchases.results.map((p) => p.department)]);
  const budget = [...depts].sort().map((d) => {
    const alloc = budgets.results.find((b) => b.department === d)?.allocated_cents ?? 0;
    return { department: d, ...budgetUse(purchases.results.filter((p) => p.department === d), alloc) };
  });
  const now = new Date();
  return json({
    fy,
    finance: all,
    purchases: purchases.results.map((p) => ({ ...p, receipt_checks: p.receipt_checks ? (JSON.parse(p.receipt_checks) as Record<string, boolean>) : {} })),
    budget,
    plans: plans.results.filter((p) => canSee(m, p.department)),
    card: bookings.results.map((b) => ({ ...b, late: lateFee(b.due_at, b.returned_at, now), out: !b.returned_at && Date.parse(b.starts_at) <= now.getTime() })),
  });
});
