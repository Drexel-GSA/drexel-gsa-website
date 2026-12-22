import assert from "node:assert/strict";
import { test } from "node:test";
import { canTick, DEFAULT_SL_LEAD, readLead, schedule, STEPS, stepsFor, today, type Plan } from "../event-plans.ts";
import type { Member } from "../types.ts";

const plan: Plan = { id: 1, title: "Winter Chill", event_date: "2027-01-15", level: 1, department: "Academic Affairs", lead_member_id: 7, needs_purchase: 1, status: "planning" };
const member = (over: Partial<Member>): Member => ({ id: 1, email: "a@drexel.edu", name: "A", role: "officer", department: null, title: null, active: 1, offboarded_at: null, created_at: "", updated_at: "", ...over });

test("deadlines follow the Org Design guide", () => {
  const s = schedule(plan, [], DEFAULT_SL_LEAD, "2026-12-18");
  const due = Object.fromEntries(s.map((x) => [x.key, x.due]));
  // Level 1: SL needs 14 days (default); GSA submits 2 weeks before that.
  assert.equal(due.event_form, "2026-12-18");
  assert.equal(due.proposal, "2026-12-02");
  assert.equal(due.comms, "2026-12-25");
  assert.equal(due.purchase_sorc, "2027-01-01");
  assert.equal(due.report, "2027-01-22");
  assert.equal(s.find((x) => x.key === "event_form")!.owner, "Student Life");
  assert.equal(s.find((x) => x.key === "proposal")!.late, true);
  assert.equal(s.find((x) => x.key === "event_form")!.soon, true);
  assert.ok(!s.some((x) => x.key === "approval"), "level 1 needs no President approval step");
});

test("higher levels add approval and a month of lead time; no purchase hides purchase steps", () => {
  const s = schedule({ ...plan, level: 3, needs_purchase: 0 }, [], { 1: 14, 2: 21, 3: 28 }, "2026-10-01");
  const keys = s.map((x) => x.key);
  assert.ok(keys.includes("approval"));
  assert.ok(!keys.includes("purchase_sorc"));
  assert.equal(s.find((x) => x.key === "event_form")!.due, "2026-11-18");
  assert.equal(stepsFor({ level: 1, needs_purchase: 1 }).length, STEPS.length - 1);
});

test("done steps aren't late; who can tick what", () => {
  const s = schedule(plan, [{ step: "proposal", state: "done", link: null, note: null, done_by: "x", done_at: "y" }], DEFAULT_SL_LEAD, "2027-01-01");
  assert.equal(s.find((x) => x.key === "proposal")!.late, false);
  const form = STEPS.find((x) => x.key === "event_form")!;
  const proposal = STEPS.find((x) => x.key === "proposal")!;
  assert.equal(canTick(member({ department: "Student Life" }), plan, form), true);
  assert.equal(canTick(member({ department: "Academic Affairs" }), plan, form), false);
  assert.equal(canTick(member({ id: 7, department: "Finance" }), plan, proposal), true);
  assert.equal(canTick(member({ id: 7, department: "Finance" }), plan, form), false);
  assert.equal(canTick(member({ role: "admin" }), plan, form), true);
});

test("lead-time setting is read safely", () => {
  assert.deepEqual(readLead('{"1":21,"2":35,"3":"x"}'), { 1: 21, 2: 35, 3: 28 });
  assert.deepEqual(readLead("not json"), DEFAULT_SL_LEAD);
  assert.match(today(new Date("2026-12-18T03:00:00Z")), /^2026-12-17$/);
});

test("high-level proposal, executive approval and event form deadlines follow dependency order for every supported lead time", () => {
  for (const level of [2,3] as const) {
    for (const lead of [0,14,21,28,60,120]) {
      const s=schedule({...plan,level,event_date:"2027-04-15"},[],{1:14,2:lead,3:lead},"2026-12-22");
      const d=Object.fromEntries(s.map(x=>[x.key,Date.parse(x.due)]));
      assert.equal((d.approval-d.proposal)/86400000,4);
      assert.equal((d.event_form-d.approval)/86400000,3);
      assert.equal((Date.parse("2027-04-15")-d.event_form)/86400000,lead+30);
    }
  }
});
