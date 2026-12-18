import assert from "node:assert/strict";
import { test } from "node:test";
import { available, isLow, isManager, isOverdue } from "../inventory.ts";
import type { Member } from "../types.ts";

const m = (over: Partial<Member>): Member => ({ id: 1, email: "a@drexel.edu", name: "A", role: "officer", department: null, title: null, active: 1, offboarded_at: null, created_at: "", updated_at: "", ...over });

test("availability, low stock and overdue", () => {
  assert.equal(available({ id: 1, kind: "equipment", quantity: 4, low_at: null, condition: "good" }, 3), 1);
  assert.equal(available({ id: 1, kind: "equipment", quantity: 4, low_at: null, condition: "good" }, 9), 0);
  assert.equal(available({ id: 1, kind: "equipment", quantity: 4, low_at: null, condition: "retired" }, 0), 0);
  assert.equal(available({ id: 2, kind: "supply", quantity: 50, low_at: 10, condition: "good" }, 0), 50);
  assert.equal(isLow({ id: 2, kind: "supply", quantity: 10, low_at: 10, condition: "good" }), true);
  assert.equal(isLow({ id: 2, kind: "supply", quantity: 11, low_at: 10, condition: "good" }), false);
  assert.equal(isLow({ id: 1, kind: "equipment", quantity: 0, low_at: 10, condition: "good" }), false);
  assert.equal(isOverdue("2027-01-10", null, "2027-01-11"), true);
  assert.equal(isOverdue("2027-01-10", null, "2027-01-10"), false);
  assert.equal(isOverdue("2027-01-10", "2027-01-12T00:00:00Z", "2027-01-15"), false);
  assert.equal(isManager(m({ department: "Student Life" })), true);
  assert.equal(isManager(m({ department: "Finance" })), false);
  assert.equal(isManager(m({ role: "admin" })), true);
});
