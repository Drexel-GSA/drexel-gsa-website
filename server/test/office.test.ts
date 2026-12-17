import assert from "node:assert/strict";
import { test } from "node:test";
import { needsAttention } from "../../web/components/portal/home-data.ts";
import { canMove, officeToDo, termEnd } from "../../web/components/portal/office-rules.ts";

test("office access is reviewed at the end of the board year", () => {
  assert.equal(termEnd("2026-12-17"), "2027-06-30");
  assert.equal(termEnd("2027-06-30"), "2027-06-30");
  assert.equal(termEnd("2027-07-01"), "2028-06-30");
});

test("records move forward, and closed ones stay closed", () => {
  assert.ok(canMove("requested", "active"));
  assert.ok(canMove("active", "removing"));
  assert.ok(canMove("removing", "removed"));
  assert.ok(canMove("removing", "active"));
  assert.ok(!canMove("requested", "removed"));
  assert.ok(!canMove("removed", "active"));
  assert.ok(!canMove("declined", "requested"));
});

test("what needs an admin: requests, access to take back, reviews past due", () => {
  const today = "2026-12-17";
  const rows = [
    { status: "requested", member_active: 1, review_on: null },
    { status: "active", member_active: 0, review_on: "2027-06-30" },
    { status: "removing", member_active: 0, review_on: "2027-06-30" },
    { status: "active", member_active: 1, review_on: "2026-12-01" },
    { status: "active", member_active: 1, review_on: "2027-06-30" },
    { status: "removed", member_active: 0, review_on: "2026-01-01" },
  ] as const;
  assert.deepEqual(officeToDo([...rows], today), { waiting: 1, toRemove: 2, review: 1 });

  const base = { today, departments: [], members: [], openGrants: [], training: { modules: [], matrix: null }, deadlines: [], newRequests: 0 };
  assert.deepEqual(needsAttention({ ...base, office: [rows[4]] }), []);
  const [item] = needsAttention({ ...base, office: [...rows] });
  assert.equal(item.section, "office");
  assert.equal(item.title, "2 cards or keys to take back");
  assert.equal(item.detail, "Also 1 request is waiting and 1 review is past due.");
  assert.equal(needsAttention({ ...base, office: [rows[0]] })[0].title, "1 person is waiting for office access");
  assert.equal(needsAttention({ ...base, office: [rows[0]] })[0].detail, "Ask Drexel for it, then mark it given.");
});
