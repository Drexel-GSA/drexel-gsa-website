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

import { clashes, easternToIso, parseItems } from "../inventory.ts";

test("lounge times, clashes and requested items", () => {
  assert.equal(easternToIso("2027-01-15T17:00"), "2027-01-15T22:00:00.000Z");
  assert.equal(easternToIso("2027-07-15T17:00"), "2027-07-15T21:00:00.000Z");
  assert.equal(easternToIso("15/01/2027"), null);
  const busy = [{ starts_at: "2027-01-15T22:00:00Z", ends_at: "2027-01-16T00:00:00Z" }];
  assert.equal(clashes("2027-01-15T23:00:00Z", "2027-01-16T01:00:00Z", busy).length, 1);
  assert.equal(clashes("2027-01-16T00:00:00Z", "2027-01-16T01:00:00Z", busy).length, 0);
  assert.deepEqual(parseItems([{ item_id: 3, qty: 2 }, { item_id: 3, qty: 1 }, { item_id: "x", qty: 1 }, { item_id: 4, qty: 0 }]), [{ item_id: 3, qty: 3 }]);
  assert.deepEqual(parseItems("nope"), []);
});
