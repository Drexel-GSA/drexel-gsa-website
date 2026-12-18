import assert from "node:assert/strict";
import { test } from "node:test";
import { canChange, clock, dayEntries, levelFor, matches, NO_FILTERS, overlaps, range, sortEntries, timeText, type Entry } from "../../web/components/portal/calendar-rules.ts";
import { readEntry } from "../calendar.ts";

const e = (over: Partial<Entry>): Entry => ({
  id: 1, title: "Winter Grad Chill", kind: "event", category: "events", due_on: "2026-12-04", end_on: null, start_time: "17:00", end_time: "19:30",
  location: "GSA lounge", stage: "approved", department: "Student Life", owner_email: "sl@drexel.edu", notes: null, done_at: null, created_by: "sl@drexel.edu", ...over,
});

test("calendar levels: admins change everything, a person's level beats their department's", () => {
  const depts = [{ department: "Executive", level: "all" as const }, { department: "Communications", level: "view" as const }];
  const people = [{ member_id: 7, level: "all" as const }];
  assert.equal(levelFor({ id: 1, role: "admin", department: null }, depts, people), "all");
  assert.equal(levelFor({ id: 2, role: "officer", department: "executive" }, depts, people), "all", "department names match without case");
  assert.equal(levelFor({ id: 3, role: "officer", department: "Communications" }, depts, people), "view");
  assert.equal(levelFor({ id: 4, role: "officer", department: "Finance" }, depts, people), "own", "a department nobody set manages its own dates");
  assert.equal(levelFor({ id: 5, role: "officer", department: null }, depts, people), "view");
  assert.equal(levelFor({ id: 7, role: "officer", department: "Communications" }, depts, people), "all");
  assert.ok(canChange("all", "Finance", null));
  assert.ok(canChange("own", "Finance", "finance"));
  assert.ok(!canChange("own", "Finance", "Student Life"));
  assert.ok(!canChange("own", "Finance", null), "whole-board dates need 'all'");
  assert.ok(!canChange("view", "Finance", "Finance"));
  assert.ok(!canChange("own", null, null));
});

test("each view covers the right days", () => {
  assert.deepEqual([range("day", "2026-12-17").from, range("day", "2026-12-17").to], ["2026-12-17", "2026-12-17"]);
  assert.deepEqual([range("week", "2026-12-17").from, range("week", "2026-12-17").to], ["2026-12-13", "2026-12-19"], "weeks start on Sunday");
  assert.deepEqual([range("month", "2026-12-17").from, range("month", "2026-12-17").to], ["2026-12-13", "2027-01-09"], "four weeks");
  assert.deepEqual([range("quarter", "2026-12-17").from, range("quarter", "2026-12-17").to], ["2026-12-01", "2027-02-28"]);
  assert.deepEqual([range("year", "2026-12-17").from, range("year", "2026-12-17").to], ["2026-01-01", "2026-12-31"]);
  assert.equal(range("quarter", "2026-12-01").step("2026-12-01", 1), "2027-03-01");
  assert.equal(range("year", "2026-12-17").step("2026-01-01", -1), "2025-01-01");
  assert.equal(range("week", "2026-12-17").step("2026-12-17", -1), "2026-12-10");
});

test("several-day entries show on each of their days", () => {
  const trip = e({ title: "Ski trip", due_on: "2027-01-30", end_on: "2027-01-31", start_time: null, end_time: null });
  assert.ok(overlaps(trip, "2027-01-31", "2027-02-06"));
  assert.ok(!overlaps(trip, "2027-02-01", "2027-02-06"));
  const day = dayEntries([e({ id: 2, due_on: "2027-01-31", start_time: "09:00" }), trip], "2027-01-31");
  assert.deepEqual(day.map((x) => x.title), ["Ski trip", "Winter Grad Chill"], "all-day first, then by time");
  assert.equal(timeText(e({})), "5 PM–7:30 PM");
  assert.equal(clock("00:15"), "12:15 AM");
  assert.equal(clock("12:00"), "12 PM");
});

test("search, filters and sorting", () => {
  const list = [
    e({ id: 1 }),
    e({ id: 2, owner_email: "fin@drexel.edu", created_by: "fin@drexel.edu", title: "Return the SORC card", kind: "deadline", category: "finance", stage: null, department: "Finance", due_on: "2026-12-01", location: null }),
    e({ id: 3, title: "Senate", kind: "meeting", category: "governance", stage: null, department: null, due_on: "2026-11-20" }),
    e({ id: 4, title: "Tuva AI talk", stage: "cancelled", due_on: "2026-11-17" }),
  ];
  const ids = (f: Partial<typeof NO_FILTERS>) => list.filter((x) => matches(x, { ...NO_FILTERS, ...f })).map((x) => x.id);
  assert.deepEqual(ids({}), [1, 2, 3], "cancelled is hidden unless asked for");
  assert.deepEqual(ids({ showDone: true }), [1, 2, 3, 4]);
  assert.deepEqual(ids({ q: "sorc" }), [2]);
  assert.deepEqual(ids({ q: "lounge chill" }), [1], "every word must match, in any field");
  assert.deepEqual(ids({ q: "lounge" }), [1, 3]);
  assert.deepEqual(ids({ departments: ["Whole board"] }), [3]);
  assert.deepEqual(ids({ departments: ["finance", "Student Life"] }), [1, 2]);
  assert.deepEqual(ids({ kinds: ["event"], showDone: true }), [1, 4]);
  assert.deepEqual(ids({ stages: ["approved"] }), [1]);
  assert.deepEqual(ids({ categories: ["governance"] }), [3]);
  assert.deepEqual(ids({ mine: "SL@drexel.edu" }), [1, 3]);
  assert.deepEqual(sortEntries(list, "date").map((x) => x.id), [4, 3, 2, 1]);
  assert.deepEqual(sortEntries(list, "title").map((x) => x.id), [2, 3, 4, 1]);
  assert.deepEqual(sortEntries(list, "stage").map((x) => x.id), [1, 4, 3, 2], "approved, cancelled, then no stage by date");
});

test("entries are checked before saving", () => {
  const ok = readEntry({ title: " Ski trip ", category: "events", kind: "event", due_on: "2027-01-30", end_on: "2027-01-31" }, null);
  assert.equal(ok.title, "Ski trip");
  assert.equal(ok.stage, "planning", "a new event starts at Planning");
  assert.equal(readEntry({ title: "x", category: "finance", kind: "deadline", due_on: "2027-01-30", stage: "approved" }, null).stage, null, "only events have a stage");
  assert.equal(readEntry({ title: "x", category: "other", due_on: "2027-01-30", end_on: "2027-01-30" }, null).end_on, null);
  assert.equal(readEntry({ title: "x", category: "other", due_on: "2027-01-30", end_time: "18:00" }, null).end_time, null, "no end time without a start");
  assert.throws(() => readEntry({ title: "x", category: "other", due_on: "2027-01-30", end_on: "2027-01-29" }, null), /last day/);
  assert.throws(() => readEntry({ title: "x", category: "other", due_on: "2027-01-30", start_time: "18:00", end_time: "17:00" }, null), /end time/);
  assert.throws(() => readEntry({ title: "x", category: "other", due_on: "2027-01-30", start_time: "6pm" }, null), /18:30/);
  assert.throws(() => readEntry({ title: "x", category: "other", kind: "party", due_on: "2027-01-30" }, null));
  const changed = readEntry({ location: "LeBow" }, { ...ok, location: null });
  assert.deepEqual([changed.title, changed.location, changed.end_on], ["Ski trip", "LeBow", "2027-01-31"], "a change keeps the other fields");
});
