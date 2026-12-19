import { json, portal } from "../../../../../server/advanced/http.ts";
import { financeLevel, loadTool, pickYear, type BudgetRow } from "../../../../../server/advanced/finance.ts";
import { mayUseBudget, toolLevelFor } from "../../../../../web/components/portal-advanced/finance-rules.ts";

/**
 * GET /api/portal/finance?year=ID : one fiscal year as the caller may see it. Finance (manage) sees everything;
 * everyone else sees their own department's budgets, lines and spending.
 * ?as=Department (Finance and admins only): the same, as someone in that department would see it, to check their view.
 */
export const onRequestGet = portal(async ({ env, data, request }) => {
  const url = new URL(request.url);
  const own = await financeLevel(env.DB, data.member, "see");
  const as = url.searchParams.get("as")?.trim().slice(0, 100) || null;
  let me = data.member;
  let level = own;
  if (as && own === "manage") {
    const t = await loadTool(env.DB, "finance");
    me = { ...data.member, id: -1, role: "officer", department: as };
    level = toolLevelFor("finance", me, t.departments, []);
  }
  const preview = as && own === "manage" ? { department: as, level } : undefined;
  const manage = level === "manage";
  if (level === "none") return json({ level, preview, years: [], year: null, budgets: [], lines: [], spend: [], orgs: [], raised: [], events: [] });
  const years = (await env.DB.prepare("SELECT id, label, starts_on, ends_on FROM fin_years ORDER BY starts_on DESC").all()).results;
  const year = await pickYear(env.DB, url.searchParams.get("year"));
  if (!year) return json({ level, preview, years, year: null, budgets: [], lines: [], spend: [], orgs: [], raised: [], events: [] });

  const all = (await env.DB.prepare("SELECT * FROM fin_budgets WHERE year_id = ?1 ORDER BY sort, name").bind(year.id).all<BudgetRow>()).results;
  const budgets = all.filter((b) => mayUseBudget(level, me.department, b.department, "see"));
  const ids = budgets.map((b) => b.id);
  const inList = ids.length ? ids.join(",") : "0";
  const [lines, spend, events] = await Promise.all([
    env.DB.prepare(`SELECT * FROM fin_lines WHERE budget_id IN (${inList}) ORDER BY budget_id, id`).all(),
    env.DB.prepare(`SELECT * FROM fin_spend WHERE budget_id IN (${inList}) ORDER BY COALESCE(event_date, paid_on, substr(created_at, 1, 10)) DESC, id DESC`).all(),
    // Events in the year, so lines and spending can be tied to them.
    env.DB.prepare("SELECT id, title, due_on, department FROM advanced_deadlines WHERE kind = 'event' AND due_on BETWEEN ?1 AND ?2 ORDER BY due_on").bind(year.starts_on, year.ends_on).all(),
  ]);
  const orgs = manage
    ? (await env.DB.prepare("SELECT o.id, o.name, o.short, o.fund, o.active, y.* FROM fin_orgs o JOIN fin_org_years y ON y.org_id = o.id AND y.year_id = ?1 ORDER BY o.name").bind(year.id).all()).results
    : [];
  const raised = manage ? (await env.DB.prepare("SELECT * FROM fin_raised WHERE year_id = ?1 ORDER BY received_on DESC, id DESC").bind(year.id).all()).results : [];
  return json({ level, preview, years, year, budgets, lines: lines.results, spend: spend.results, orgs, raised, events: events.results, all_budgets: manage ? undefined : all.length });
});
