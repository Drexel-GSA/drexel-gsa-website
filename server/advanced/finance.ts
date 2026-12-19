/**
 * Finance on the server: who may do what (from the tools admins assign), the fiscal year being looked at, and reading
 * money fields. The sums themselves live in finance-rules.ts so the browser and the server agree.
 */
import { HttpError } from "./http.ts";
import type { D1Database, Member } from "./types.ts";
import { str } from "./validate.ts";
import { atLeast, fiscalLabel, fiscalRange, mayUseBudget, toCents, toolLevelFor, type Tool, type ToolLevel } from "../../web/components/portal-advanced/finance-rules.ts";

export async function loadTool(db: D1Database, tool: Tool) {
  const [d, p] = await Promise.all([
    db.prepare("SELECT department, level FROM tool_levels WHERE tool = ?1 ORDER BY department").bind(tool).all<{ department: string; level: ToolLevel }>(),
    db.prepare("SELECT member_id, level FROM tool_people WHERE tool = ?1").bind(tool).all<{ member_id: number; level: ToolLevel }>(),
  ]);
  return { departments: d.results, people: p.results };
}

export async function toolLevel(db: D1Database, me: Member, tool: Tool): Promise<ToolLevel> {
  const l = await loadTool(db, tool);
  return toolLevelFor(tool, me, l.departments, l.people);
}

/** The caller's Finance level, refusing anyone below `need`. */
export async function financeLevel(db: D1Database, me: Member, need: ToolLevel = "see") {
  const level = await toolLevel(db, me, "finance");
  if (!atLeast(level, need)) throw new HttpError(403, need === "manage" ? "Only Finance can do that." : "You don't have access to Finance. Ask an admin.");
  return level;
}

export type BudgetRow = { id: number; year_id: number; name: string; department: string | null; kind: string; allocated_cents: number; sort: number; notes: string | null };

export async function budgetFor(db: D1Database, id: number, me: Member, level: ToolLevel, need: "see" | "record") {
  const b = await db.prepare("SELECT * FROM fin_budgets WHERE id = ?1").bind(id).first<BudgetRow>();
  if (!b) throw new HttpError(404, "That budget doesn't exist.");
  if (!mayUseBudget(level, me.department, b.department, need)) throw new HttpError(403, need === "see" ? "That budget belongs to another department." : "You can only ask to spend from your own department's budget.");
  return b;
}

/** The year asked for, else the one today falls in, else the latest. Null when there are none. */
export async function pickYear(db: D1Database, asked: string | null) {
  if (asked && /^\d+$/.test(asked)) {
    const y = await db.prepare("SELECT * FROM fin_years WHERE id = ?1").bind(Number(asked)).first<YearRow>();
    if (y) return y;
  }
  const today = new Date().toISOString().slice(0, 10);
  return (
    (await db.prepare("SELECT * FROM fin_years WHERE starts_on <= ?1 AND ends_on >= ?1").bind(today).first<YearRow>()) ??
    (await db.prepare("SELECT * FROM fin_years ORDER BY starts_on DESC LIMIT 1").first<YearRow>())
  );
}
export type YearRow = { id: number; label: string; starts_on: string; ends_on: string; notes: string | null };

/** A money field: null when blank; refuses nonsense and negative or huge amounts. */
export function moneyField(body: Record<string, unknown>, field: string, opts: { required?: boolean; max?: number } = {}): number | null {
  const c = toCents(body[field]);
  if (c === null) {
    if (opts.required) throw new HttpError(400, `Give the ${field.replace(/_cents$|_/g, " ").trim()} in dollars.`);
    return null;
  }
  if (Number.isNaN(c) || c < 0 || c > (opts.max ?? 1_000_000) * 100) throw new HttpError(400, `The ${field.replace(/_cents$|_/g, " ").trim()} must be an amount in dollars, like 250 or 1,234.50.`);
  return c;
}

export function yearLabel(body: Record<string, unknown>) {
  const label = str(body, "label", { max: 8 })?.toUpperCase() ?? fiscalLabel(new Date().toISOString().slice(0, 10));
  if (!/^FY\d{2}$/.test(label)) throw new HttpError(400, "Name the year like FY27.");
  return { label, ...fiscalRange(label) };
}
