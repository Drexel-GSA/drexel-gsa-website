import assert from "node:assert/strict";
import test from "node:test";
import { publicAwards } from "../public-awards.ts";

test("public awards: only published years, only name, tier and award; zero awards left off", async () => {
  let sql = "";
  const rows = [
    { label: "FY26", starts_on: "2025-07-01", name: "DEGS", short: null, tier: 2, requested_cents: 100000, cut_pct: 10, other_cut_cents: 0, final_cents: null, fund: "SECRET-123", notes: "private" },
    { label: "FY26", starts_on: "2025-07-01", name: "DIG", short: "Drexel Indian Grads", tier: 1, requested_cents: 50000, cut_pct: 0, other_cut_cents: 0, final_cents: 40000 },
    { label: "FY26", starts_on: "2025-07-01", name: "Nothing", short: null, tier: 1, requested_cents: null, cut_pct: null, other_cut_cents: null, final_cents: null },
  ];
  const db = { prepare: (q: string) => { sql = q; return { all: async () => ({ results: rows }) }; } } as any;
  const years = await publicAwards(db);
  assert.match(sql, /awards_public = 1/);
  assert.doesNotMatch(sql, /fund|notes|reason|reviewer/);
  assert.equal(years.length, 1);
  assert.deepEqual(years[0].orgs.map((o) => [o.name, o.award_cents]), [["DEGS", 90000], ["DIG", 40000]]);
  assert.equal(years[0].total_cents, 130000);
  assert.ok(!JSON.stringify(years).includes("SECRET"));
});
