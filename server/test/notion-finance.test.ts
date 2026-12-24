import assert from "node:assert/strict";
import test from "node:test";
import { advancedNotionSetup } from "../advanced/notion-config.ts";
import { matchColumns, spendHash, spendValues, toProperties, type SpendRow } from "../advanced/notion-finance.ts";

const row: SpendRow = {
  id: 7, item: "Pizza, Grad Chill", vendor: "Allegro", amount_cents: 12345, status: "approved", kind: "Food",
  event_date: "2027-01-20", pr_number: "PR-1", pr_date: null, paid_on: null, budget: "Student Life", department: "Student Life", year: "FY27",
  notion_page_id: null, notion_hash: null,
};

test("finance sync: only columns Notion has are filled, matched by name and type", () => {
  const { use, missing } = matchColumns({ Name: { type: "title" }, "portal id": { type: "number" }, Amount: { type: "number" }, Status: { type: "status" }, Vendor: { type: "number" } });
  assert.deepEqual(use.map((u) => u.col), ["Item", "Portal ID", "Amount", "Status"]);
  assert.ok(missing.includes("Vendor"), "a column of the wrong type is skipped, not overwritten");
  const props = toProperties(spendValues(row), use) as Record<string, any>;
  assert.equal(props.Name.title[0].text.content, "Pizza, Grad Chill");
  assert.equal(props["portal id"].number, 7);
  assert.equal(props.Amount.number, 123.45);
  assert.deepEqual(props.Status, { status: { name: "Approved" } });
});

test("finance sync: no receipts, notes or requester leave the portal; select names drop commas", () => {
  const v = spendValues(row);
  for (const k of Object.keys(v)) assert.ok(!/receipt|note|request/i.test(k), k);
  const props = toProperties(v, [{ col: "Budget", name: "Budget", type: "select" }, { col: "Item", name: "T", type: "select" }]) as Record<string, any>;
  assert.equal(props.T.select.name, "Pizza  Grad Chill");
  assert.equal(spendHash(v), spendHash({ ...v }));
  assert.notEqual(spendHash(v), spendHash({ ...v, Amount: 1 }));
});

test("finance sync: off unless enabled, with its own source not shared with other Notion databases", () => {
  const base = { ADVANCED_NOTION_ENABLED: "true", NOTION_WRITE_TOKEN: "w", NOTION_FINANCE_SOURCE: "abc-1" } as any;
  assert.ok(advancedNotionSetup(base, "finance"));
  assert.equal(advancedNotionSetup({ ...base, ADVANCED_NOTION_ENABLED: "false" }, "finance"), null);
  assert.equal(advancedNotionSetup({ ...base, NOTION_CALENDAR_SOURCE: "ABC1" }, "finance"), null);
  assert.equal(advancedNotionSetup({ ...base, NOTION_CALENDAR_SOURCE: "cal" }, "calendar")?.source, "cal");
  assert.equal(advancedNotionSetup({ ...base, NOTION_CALENDAR_SOURCE: "abc1" }, "calendar"), null);
  const own = { ...base, NOTION_FINANCE_TOKEN: "f", NOTION_DOCS_SOURCE: "docs" };
  assert.equal(advancedNotionSetup(own, "finance")?.token, "f", "finance can use its own connection");
  assert.equal(advancedNotionSetup(own, "docs")?.token, "w", "the library keeps the shared one");
  assert.equal(advancedNotionSetup({ ...own, NOTION_TOKEN: "f" }, "finance"), null, "never the roster key");
});
