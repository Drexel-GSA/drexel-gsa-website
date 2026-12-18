import assert from "node:assert/strict";
import { test } from "node:test";
import { budgetUse, canMove, cardHeldUntil, fiscalYear, lateFee, money, overlaps } from "../finance.ts";
import type { Member } from "../types.ts";

const m = (over: Partial<Member>): Member => ({ id: 5, email: "a@drexel.edu", name: "A", role: "officer", department: "Student Life", title: null, active: 1, offboarded_at: null, created_at: "", updated_at: "", ...over });

test("fiscal year runs July to June", () => {
  assert.equal(fiscalYear("2026-12-18"), "2026-27");
  assert.equal(fiscalYear("2027-06-30"), "2026-27");
  assert.equal(fiscalYear("2027-07-01"), "2027-28");
  assert.equal(fiscalYear("2099-08-01"), "2099-00");
});

test("who can move a purchase", () => {
  const p = { requested_by: 5, status: "submitted" as const };
  assert.equal(canMove(m({ department: "Finance", id: 9 }), p, "approved"), true);
  assert.equal(canMove(m({}), p, "approved"), false);
  assert.equal(canMove(m({}), p, "canceled"), true);
  assert.equal(canMove(m({}), { requested_by: 5, status: "approved" }, "canceled"), false);
  assert.equal(canMove(m({}), { requested_by: 5, status: "approved" }, "purchased"), true);
  assert.equal(canMove(m({}), { requested_by: 5, status: "purchased" }, "receipts_in"), true);
  assert.equal(canMove(m({}), { requested_by: 5, status: "receipts_in" }, "reconciled"), false);
  assert.equal(canMove(m({ id: 6 }), { requested_by: 5, status: "approved" }, "purchased"), false);
});

test("budget against spend with 75% and 90% alerts", () => {
  const rows = [
    { status: "reconciled" as const, amount_cents: 10000, actual_cents: 9000 },
    { status: "approved" as const, amount_cents: 60000, actual_cents: null },
    { status: "declined" as const, amount_cents: 99999, actual_cents: null },
    { status: "submitted" as const, amount_cents: 5000, actual_cents: null },
  ];
  const u = budgetUse(rows, 80000);
  assert.equal(u.spent, 9000);
  assert.equal(u.committed, 60000);
  assert.equal(u.left, 11000);
  assert.equal(u.alert, "75");
  assert.equal(budgetUse(rows, 70000).alert, "90");
  assert.equal(budgetUse(rows, 0).alert, null);
});

test("SORC card late fee is $25 per started day; out-and-late blocks new bookings", () => {
  assert.deepEqual(lateFee("2027-01-10T17:00:00Z", "2027-01-10T16:00:00Z"), { days: 0, cents: 0 });
  assert.deepEqual(lateFee("2027-01-10T17:00:00Z", "2027-01-10T18:00:00Z"), { days: 1, cents: 2500 });
  assert.deepEqual(lateFee("2027-01-10T17:00:00Z", null, new Date("2027-01-12T18:00:00Z")), { days: 3, cents: 7500 });
  const now = new Date("2027-01-12T00:00:00Z");
  assert.equal(cardHeldUntil({ due_at: "2027-01-10T17:00:00Z", returned_at: null }, now), "9999-12-31T00:00:00.000Z");
  assert.equal(cardHeldUntil({ due_at: "2027-01-15T17:00:00Z", returned_at: null }, now), "2027-01-15T17:00:00Z");
  assert.equal(overlaps("2027-01-11T10:00:00Z", "2027-01-11T12:00:00Z", "2027-01-11T11:00:00Z", "2027-01-11T13:00:00Z"), true);
  assert.equal(overlaps("2027-01-11T10:00:00Z", "2027-01-11T12:00:00Z", "2027-01-11T12:00:00Z", "2027-01-11T13:00:00Z"), false);
  assert.equal(money(123456), "$1,234.56");
});
