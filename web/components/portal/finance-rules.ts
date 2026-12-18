/**
 * Finance: tools and their levels, budgets, spending requests, sponsored organization allocations, and the sums behind
 * the reports. Shared by the browser and the server. Money is always whole cents.
 */

/** Tools admins give to departments or people. More will follow (projects, judging). */
export const TOOLS = [
  {
    key: "finance",
    label: "Finance",
    text: "Budgets, spending requests, sponsored organization allocations and reports.",
    // Departments with no setting of their own: they see their own budgets and can request spending from them.
    fallback: "record",
    levels: {
      none: "Can't open it.",
      see: "Sees their own department's budget and spending.",
      record: "Also plans their department's budget lines and asks for spending, which Finance approves.",
      manage: "Everything: every budget, approvals, PR numbers, payments, organizations and reports.",
    },
  },
  {
    key: "awards",
    label: "Funding reviews",
    text: "The travel subsidy and health deductible subsidy: applications to review, the reviewer rota, awards and what's left. No student names.",
    // Anyone on the board can see the totals; Academic Affairs runs it.
    fallback: "see",
    levels: {
      none: "Can't open it (unless they are assigned a review).",
      see: "Sees the totals and every application's details (never names).",
      record: "Also logs applications from InfoReady and records outcomes.",
      manage: "Everything: allocations and caps, the reviewer rota, reassigning and deleting.",
    },
  },
] as const;
export type Tool = (typeof TOOLS)[number]["key"];
export const isTool = (v: unknown): v is Tool => TOOLS.some((t) => t.key === v);

export const TOOL_LEVELS = [
  { key: "none", label: "No access", text: "Can't open it." },
  { key: "see", label: "See", text: "Sees their own department's budget and spending." },
  { key: "record", label: "Record", text: "Also plans their department's budget lines and asks for spending, which Finance approves." },
  { key: "manage", label: "Manage", text: "Everything: every budget, approvals, PR numbers, payments, organizations and reports." },
] as const;
export type ToolLevel = (typeof TOOL_LEVELS)[number]["key"];
export const isToolLevel = (v: unknown): v is ToolLevel => TOOL_LEVELS.some((l) => l.key === v);
const rank = (l: ToolLevel) => TOOL_LEVELS.findIndex((x) => x.key === l);
export const atLeast = (have: ToolLevel, need: ToolLevel) => rank(have) >= rank(need);

/** A person's level: admins manage everything; otherwise their own setting, else their department's, else the tool's fallback. */
export function toolLevelFor(
  tool: Tool,
  me: { id: number; role: string; department: string | null },
  departments: { department: string; level: ToolLevel }[],
  people: { member_id: number; level: ToolLevel }[],
): ToolLevel {
  if (me.role === "admin") return "manage";
  const own = people.find((p) => p.member_id === me.id);
  if (own) return own.level;
  const dept = me.department ? departments.find((d) => d.department.toLowerCase() === me.department!.toLowerCase()) : undefined;
  if (dept) return dept.level;
  const t = TOOLS.find((x) => x.key === tool)!;
  return me.department ? t.fallback : "none";
}

/** Whether someone at this level may look at, or ask to spend from, a budget. */
export function mayUseBudget(level: ToolLevel, myDepartment: string | null, budgetDepartment: string | null, need: "see" | "record") {
  if (level === "manage") return true;
  if (!atLeast(level, need)) return false;
  return Boolean(myDepartment && budgetDepartment && myDepartment.toLowerCase() === budgetDepartment.toLowerCase());
}

export const BUDGET_KINDS = [
  { key: "department", label: "Department" },
  { key: "fund", label: "Set-aside fund" },
  { key: "suborgs", label: "Sponsored organizations" },
] as const;
export type BudgetKind = (typeof BUDGET_KINDS)[number]["key"];

export const QUARTERS = ["Fall", "Winter", "Spring", "Summer", "Multiple"] as const;
export const LINE_CATEGORIES = ["Social", "Cultural", "Civic Engagement", "Personal Development", "Professional Development", "Operations"] as const;
export const SPEND_KINDS = ["Food", "Credit card", "Online order", "Fund transfer", "Merchandise", "Services", "Tickets", "Supplies", "Other"] as const;

export const SPEND_STATUSES = [
  { key: "requested", label: "Requested", text: "Waiting for Finance" },
  { key: "approved", label: "Approved", text: "Approved; not paid yet" },
  { key: "paid", label: "Paid", text: "Paid or charged" },
  { key: "declined", label: "Declined", text: "Not approved" },
] as const;
export type SpendStatus = (typeof SPEND_STATUSES)[number]["key"];
export const isSpendStatus = (v: unknown): v is SpendStatus => SPEND_STATUSES.some((s) => s.key === v);

/** Sponsored organization tiers: the most each tier can be given, and how much more than last year it may ask for. */
export const TIERS = [
  { tier: 1, max: 50_000, growth: 0.25 },
  { tier: 2, max: 299_900, growth: 0.2 },
  { tier: 3, max: 699_900, growth: 0.15 },
  { tier: 4, max: 999_900, growth: 0.1 },
  { tier: 5, max: null, growth: 0.05 },
] as const;
export const tierOf = (t: number | null | undefined) => TIERS.find((x) => x.tier === t) ?? null;

// Money ------------------------------------------------------------------------------------------------------------

/** "$1,234.50", "1234.5" or 1234.5 → 123450 cents. Null for blank; NaN for nonsense. */
export function toCents(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
export const money = (c: number | null | undefined, whole = false) =>
  c == null ? "—" : `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`;
/** Short form for charts: $1.2k, $34k, $1.1M. */
export function shortMoney(c: number) {
  const d = c / 100;
  if (Math.abs(d) >= 1e6) return `$${(d / 1e6).toFixed(1)}M`;
  if (Math.abs(d) >= 1e4) return `$${Math.round(d / 1e3)}k`;
  if (Math.abs(d) >= 1e3) return `$${(d / 1e3).toFixed(1)}k`;
  return `$${Math.round(d)}`;
}
export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

// Fiscal years run July to June: FY27 is July 1, 2026 to June 30, 2027. ------------------------------------------------

export const fiscalLabel = (date: string) => {
  const [y, m] = date.split("-").map(Number);
  return `FY${String((m >= 7 ? y + 1 : y) % 100).padStart(2, "0")}`;
};
export function fiscalRange(label: string) {
  const yy = Number(label.replace(/^FY/i, ""));
  const end = 2000 + yy;
  return { starts_on: `${end - 1}-07-01`, ends_on: `${end}-06-30` };
}
/** The twelve months of a fiscal year, as YYYY-MM. */
export function fiscalMonths(startsOn: string) {
  const [y, m] = startsOn.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const mm = ((m - 1 + i) % 12) + 1;
    return `${y + Math.floor((m - 1 + i) / 12)}-${String(mm).padStart(2, "0")}`;
  });
}

// Sums -------------------------------------------------------------------------------------------------------------

export type Budget = { id: number; name: string; department: string | null; kind: BudgetKind; allocated_cents: number };
export type Line = { id: number; budget_id: number; name: string; expected_cents: number | null; approved_cents: number | null };
export type Spend = { id: number; budget_id: number; line_id: number | null; event_id: number | null; amount_cents: number; status: SpendStatus; event_date: string | null; created_at: string; paid_on: string | null };
export type OrgYear = { requested_cents: number | null; cut_pct: number | null; other_cut_cents: number | null; final_cents: number | null; raised_cents: number | null; spent_cents: number | null; tier: number | null };

export type Totals = { allocated: number; planned: number; approved: number; spent: number; committed: number; requested: number; left: number };

/**
 * One budget's figures. Spent is what's paid; committed is approved but not paid yet; left is what remains after both.
 * Requests waiting for Finance are shown but don't count against the budget.
 */
export function totalsFor(b: Pick<Budget, "id" | "allocated_cents">, lines: Line[], spend: Spend[]): Totals {
  const mine = spend.filter((s) => s.budget_id === b.id);
  const sum = (st: SpendStatus) => mine.filter((s) => s.status === st).reduce((n, s) => n + s.amount_cents, 0);
  const ls = lines.filter((l) => l.budget_id === b.id);
  const spent = sum("paid");
  const committed = sum("approved");
  return {
    allocated: b.allocated_cents,
    planned: ls.reduce((n, l) => n + (l.expected_cents ?? 0), 0),
    approved: ls.reduce((n, l) => n + (l.approved_cents ?? 0), 0),
    spent,
    committed,
    requested: sum("requested"),
    left: b.allocated_cents - spent - committed,
  };
}

export function addTotals(all: Totals[]): Totals {
  const z: Totals = { allocated: 0, planned: 0, approved: 0, spent: 0, committed: 0, requested: 0, left: 0 };
  for (const t of all) for (const k of Object.keys(z) as (keyof Totals)[]) z[k] += t[k];
  return z;
}

/** What one budget line has cost so far (paid and approved spending tied to it). */
export const lineActual = (lineId: number, spend: Spend[]) => spend.filter((s) => s.line_id === lineId && (s.status === "paid" || s.status === "approved")).reduce((n, s) => n + s.amount_cents, 0);

/** Spending by month across a fiscal year, paid and approved, with a running total. */
export function monthly(spend: Spend[], months: string[]) {
  const per = months.map((m) => spend.filter((s) => (s.status === "paid" || s.status === "approved") && (s.paid_on ?? s.event_date ?? s.created_at).slice(0, 7) === m).reduce((n, s) => n + s.amount_cents, 0));
  let run = 0;
  return months.map((m, i) => ({ month: m, amount: per[i], total: (run += per[i]) }));
}

/** A sponsored organization's allocation after cuts: requested, less a percentage cut, less any other cut, never below zero. */
export function afterCuts(o: Pick<OrgYear, "requested_cents" | "cut_pct" | "other_cut_cents">) {
  if (o.requested_cents == null) return null;
  const pctCut = Math.round((o.requested_cents * (o.cut_pct ?? 0)) / 100);
  return Math.max(0, o.requested_cents - pctCut - (o.other_cut_cents ?? 0));
}
/** Flags for a sponsored organization's row: over its tier's maximum, and whether it raised more than 10% of its allocation. */
export function orgFlags(o: OrgYear) {
  const max = tierOf(o.tier)?.max ?? null;
  const final = o.final_cents ?? afterCuts(o);
  return {
    overMax: max != null && final != null && final > max,
    raisedOver10: final != null && final > 0 && (o.raised_cents ?? 0) > final * 0.1,
    spentPct: final ? pct(o.spent_cents ?? 0, final) : 0,
  };
}
