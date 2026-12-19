import assert from "node:assert/strict";
import { test } from "node:test";
import { afterCuts, fiscalLabel, fiscalMonths, fiscalRange, lineActual, mayUseBudget, money, monthly, orgFlags, shortMoney, toCents, toolLevelFor, totalsFor, type Spend } from "../../web/components/portal-advanced/finance-rules.ts";
import { book } from "../../web/components/portal-advanced/xlsx.ts";

const person = (over: Partial<{ id: number; role: string; department: string | null }> = {}) => ({ id: 7, role: "member", department: "Student Life", ...over });

test("tool levels: admin manages, a person's own level wins, then their department's, then the default", () => {
  const depts = [{ department: "Finance", level: "manage" as const }, { department: "student life", level: "see" as const }];
  assert.equal(toolLevelFor("finance", person({ role: "admin", department: null }), depts, []), "manage");
  assert.equal(toolLevelFor("finance", person(), depts, []), "see", "department names match without regard to case");
  assert.equal(toolLevelFor("finance", person(), depts, [{ member_id: 7, level: "record" }]), "record");
  assert.equal(toolLevelFor("finance", person({ department: "Communications" }), depts, []), "record", "no department setting: the tool's default");
  assert.equal(toolLevelFor("finance", person({ department: null }), depts, []), "none", "no department at all: nothing");
});

test("a budget is open to its own department, and every budget to Finance", () => {
  assert.equal(mayUseBudget("manage", null, "Student Life", "record"), true);
  assert.equal(mayUseBudget("record", "Student Life", "student life", "record"), true);
  assert.equal(mayUseBudget("see", "Student Life", "Student Life", "record"), false, "see can't ask to spend");
  assert.equal(mayUseBudget("see", "Student Life", "Student Life", "see"), true);
  assert.equal(mayUseBudget("record", "Student Life", "Academic Affairs", "see"), false, "another department's budget");
  assert.equal(mayUseBudget("record", "Student Life", null, "see"), false, "Finance-only budgets");
  assert.equal(mayUseBudget("none", "Student Life", "Student Life", "see"), false);
});

test("money reads dollars and shows cents", () => {
  assert.equal(toCents("$1,234.50"), 123450);
  assert.equal(toCents(12.345), 1235);
  assert.equal(toCents(""), null);
  assert.ok(Number.isNaN(toCents("twelve")));
  assert.equal(money(123450), "$1,234.50");
  assert.equal(money(-5000, true), "−$50");
  assert.equal(money(null), "—");
  assert.equal(shortMoney(30731400), "$307k");
  assert.equal(shortMoney(150000), "$1.5k");
});

test("fiscal years run July to June", () => {
  assert.equal(fiscalLabel("2026-07-01"), "FY27");
  assert.equal(fiscalLabel("2026-06-30"), "FY26");
  assert.deepEqual(fiscalRange("FY27"), { starts_on: "2026-07-01", ends_on: "2027-06-30" });
  const m = fiscalMonths("2026-07-01");
  assert.equal(m.length, 12);
  assert.equal(m[0], "2026-07");
  assert.equal(m[6], "2027-01");
  assert.equal(m[11], "2027-06");
});

const spend = (id: number, status: Spend["status"], amount: number, more: Partial<Spend> = {}): Spend => ({ id, budget_id: 1, line_id: null, event_id: null, amount_cents: amount, status, event_date: null, created_at: "2026-09-01T00:00:00Z", paid_on: null, ...more });

test("budget totals: paid is spent, approved is committed, requests and declines don't count", () => {
  const s = [spend(1, "paid", 10000), spend(2, "approved", 5000), spend(3, "requested", 7000), spend(4, "declined", 99900), spend(5, "paid", 1000, { budget_id: 2 })];
  const t = totalsFor({ id: 1, allocated_cents: 20000 }, [{ id: 1, budget_id: 1, name: "a", expected_cents: 15000, approved_cents: 12000 }], s);
  assert.deepEqual(t, { allocated: 20000, planned: 15000, approved: 12000, spent: 10000, committed: 5000, requested: 7000, left: 5000 });
  assert.equal(totalsFor({ id: 1, allocated_cents: 12000 }, [], s).left, -3000, "over budget shows as negative");
  assert.equal(lineActual(9, [spend(1, "paid", 300, { line_id: 9 }), spend(2, "requested", 500, { line_id: 9 }), spend(3, "approved", 200, { line_id: 9 })]), 500);
});

test("spending by month is a running total, dated by payment, then event, then request", () => {
  const months = fiscalMonths("2026-07-01");
  const out = monthly([spend(1, "paid", 100, { paid_on: "2026-08-03" }), spend(2, "approved", 50, { event_date: "2026-10-10" }), spend(3, "requested", 999), spend(4, "paid", 25, { created_at: "2026-08-20T00:00:00Z" })], months);
  assert.deepEqual(out.slice(0, 5).map((m) => m.total), [0, 125, 125, 175, 175]);
  assert.equal(out[11].total, 175);
});

test("sponsored organizations: cuts, tier maximum and the 10% fundraising flag", () => {
  assert.equal(afterCuts({ requested_cents: 100000, cut_pct: 2, other_cut_cents: 5000 }), 93000);
  assert.equal(afterCuts({ requested_cents: 1000, cut_pct: 0, other_cut_cents: 5000 }), 0, "never below zero");
  assert.equal(afterCuts({ requested_cents: null, cut_pct: 2, other_cut_cents: null }), null);
  const f = orgFlags({ tier: 1, requested_cents: 60000, cut_pct: null, other_cut_cents: null, final_cents: null, raised_cents: 7000, spent_cents: 30000 });
  assert.equal(f.overMax, true, "tier 1 tops out at $500");
  assert.equal(f.raisedOver10, true);
  assert.equal(f.spentPct, 50);
  assert.equal(orgFlags({ tier: 5, requested_cents: 9e7, cut_pct: null, other_cut_cents: null, final_cents: null, raised_cents: null, spent_cents: null }).overMax, false, "tier 5 has no maximum");
});

test("an Excel workbook with several sheets", async () => {
  const bytes = book([{ name: "Summary", header: ["Budget", "Allocated"], rows: [["Student Life", "108000.00"]] }, { name: "Spending", header: ["Item"], rows: [["Pizza & <drinks>"]] }]);
  assert.equal(String.fromCharCode(bytes[0], bytes[1]), "PK");
  const text = new TextDecoder("latin1").decode(bytes);
  assert.match(text, /xl\/worksheets\/sheet2\.xml/);
  assert.match(text, /Pizza &amp; &lt;drinks&gt;/);
  assert.match(text, /<sheet name="Spending"/);
});
