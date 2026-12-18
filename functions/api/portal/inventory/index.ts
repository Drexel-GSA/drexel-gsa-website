/** GET /api/portal/inventory : items with availability, open and recent checkouts, recent supply moves. */
import { json, portal } from "../../../../server/http.ts";
import { available, isLow, isManager, isOverdue, type Item } from "../../../../server/inventory.ts";
import { today } from "../../../../server/event-plans.ts";

type Row = Item & { name: string; category: string | null; unit: string | null; location: string | null; notes: string | null };
type Loan = { id: number; item_id: number; item_name: string; quantity: number; member_id: number; member_name: string | null; plan_id: number | null; plan_title: string | null; purpose: string | null; out_at: string; due_on: string; returned_at: string | null; return_note: string | null };

export const onRequestGet = portal(async ({ env, data }) => {
  const [items, loans, plans, members] = await Promise.all([
    env.DB.prepare("SELECT * FROM inventory_items ORDER BY kind, category, name").all<Row>(),
    env.DB.prepare(
      `SELECT c.*, i.name AS item_name, m.name AS member_name, p.title AS plan_title FROM inventory_checkouts c
         JOIN inventory_items i ON i.id = c.item_id LEFT JOIN members m ON m.id = c.member_id LEFT JOIN event_plans p ON p.id = c.plan_id
        WHERE c.returned_at IS NULL OR c.returned_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-45 days') ORDER BY c.returned_at IS NOT NULL, c.due_on`,
    ).all<Loan>(),
    env.DB.prepare("SELECT id, title, event_date FROM event_plans WHERE status = 'planning' ORDER BY event_date").all<{ id: number; title: string; event_date: string }>(),
    env.DB.prepare("SELECT id, name FROM members WHERE active = 1 ORDER BY name").all<{ id: number; name: string }>(),
  ]);
  const t = today();
  const out = new Map<number, number>();
  for (const l of loans.results) if (!l.returned_at) out.set(l.item_id, (out.get(l.item_id) ?? 0) + l.quantity);
  return json({
    today: t,
    manager: isManager(data.member),
    items: items.results.map((i) => ({ ...i, out: out.get(i.id) ?? 0, available: available(i, out.get(i.id) ?? 0), low: isLow(i) })),
    loans: loans.results.map((l) => ({ ...l, overdue: isOverdue(l.due_on, l.returned_at, t) })),
    plans: plans.results,
    members: members.results,
  });
});
