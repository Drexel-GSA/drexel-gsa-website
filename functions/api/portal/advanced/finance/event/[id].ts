import { toolLevel, type BudgetRow } from "../../../../../../server/advanced/finance.ts";
import { idParam, json, portal } from "../../../../../../server/advanced/http.ts";
import { atLeast, mayUseBudget } from "../../../../../../web/components/portal-advanced/finance-rules.ts";

/**
 * GET /api/portal/finance/event/:id : the money tied to one calendar event (budget lines and spending), as far as the
 * caller may see it. Shown on the event in the calendar. Empty for anyone without Finance access.
 */
export const onRequestGet = portal(async (ctx) => {
  const { env, data } = ctx;
  const id = idParam(ctx);
  const level = await toolLevel(env.DB, data.member, "finance");
  if (!atLeast(level, "see")) return json({ level, lines: [], spend: [] });
  const [lines, spend] = await Promise.all([
    env.DB.prepare("SELECT l.id, l.name, l.expected_cents, l.approved_cents, b.id AS budget_id, b.name AS budget, b.department FROM fin_lines l JOIN fin_budgets b ON b.id = l.budget_id WHERE l.event_id = ?1").bind(id).all<{ department: string | null } & Record<string, unknown>>(),
    env.DB.prepare("SELECT s.id, s.item, s.amount_cents, s.status, b.id AS budget_id, b.name AS budget, b.department FROM fin_spend s JOIN fin_budgets b ON b.id = s.budget_id WHERE s.event_id = ?1 OR s.line_id IN (SELECT id FROM fin_lines WHERE event_id = ?1)").bind(id).all<{ department: string | null } & Record<string, unknown>>(),
  ]);
  const ok = (r: { department: string | null }) => mayUseBudget(level, data.member.department, (r as unknown as BudgetRow).department, "see");
  return json({ level, lines: lines.results.filter(ok), spend: spend.results.filter(ok) });
});
