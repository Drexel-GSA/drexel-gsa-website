import assert from "node:assert/strict";
import { test } from "node:test";
import { canMove, officeToDo, termEnd } from "../../web/components/portal-advanced/office-rules.ts";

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

});
