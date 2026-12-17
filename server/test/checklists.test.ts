import assert from "node:assert/strict";
import { test } from "node:test";
import { appliesTo, checklist, progress, type Facts, type Step } from "../../web/components/portal/checklist-rules.ts";
import { needsAttention } from "../../web/components/portal/home-data.ts";

const step = (id: number, kind: Step["kind"], auto: string | null = null, departments: string | null = null): Step => ({ id, kind, title: `Step ${id}`, detail: null, owner: null, departments, auto, sort: id });
const steps = [step(1, "joining"), step(2, "joining", "profile"), step(3, "joining", "system:DragonLink"), step(4, "joining", "office"), step(5, "joining", "system:SORC credit card", "Finance, Executive"), step(6, "leaving", "system:DragonLink"), step(7, "leaving", "office")];
const nothing: Facts = { profileDone: false, trainingDone: false, office: { active: false, toTakeBack: false }, systems: [] };

test("department-only steps apply to those departments; blank means everyone", () => {
  assert.ok(appliesTo({ departments: null }, null));
  assert.ok(appliesTo({ departments: "Finance, Executive" }, "executive"));
  assert.ok(!appliesTo({ departments: "Finance" }, "Student Life"));
  assert.deepEqual(checklist("joining", steps, "Student Life", nothing, []).map((i) => i.id), [1, 2, 3, 4]);
  assert.deepEqual(checklist("joining", steps, "Finance", nothing, []).map((i) => i.id), [1, 2, 3, 4, 5]);
});

test("steps tick themselves from what the portal knows", () => {
  const joined = checklist("joining", steps, "Finance", { profileDone: true, trainingDone: true, office: { active: true, toTakeBack: true }, systems: ["DragonLink"] }, []);
  assert.deepEqual(joined.map((i) => i.state), ["open", "done", "done", "done", "open"]);
  assert.equal(joined[1].how, "auto");
  // Leaving is the other way round: done once access is gone.
  assert.deepEqual(checklist("leaving", steps, null, { ...nothing, systems: ["DragonLink"], office: { active: false, toTakeBack: true } }, []).map((i) => i.state), ["open", "open"]);
  assert.deepEqual(checklist("leaving", steps, null, nothing, []).map((i) => i.state), ["done", "done"]);
});

test("a tick by hand, or not needed, wins and is counted", () => {
  const items = checklist("joining", steps, null, nothing, [{ step_id: 1, state: "done", marked_at: "2026-12-17T00:00:00Z", marked_by: "a@drexel.edu" }, { step_id: 4, state: "skipped", marked_at: "2026-12-17T00:00:00Z", marked_by: "a@drexel.edu" }]);
  assert.deepEqual(items.map((i) => i.state), ["done", "open", "open", "skipped"]);
  assert.deepEqual(progress(items), { done: 2, total: 4 });
});

test("the home page lists people still joining, and people who left with steps open", () => {
  const base = { today: "2026-12-17", departments: [], members: [], openGrants: [], training: { modules: [], matrix: null }, deadlines: [], newRequests: 0 };
  const c = (kind: "joining" | "leaving", ...states: string[]) => ({ kind, items: states.map((state) => ({ state })) });
  assert.deepEqual(needsAttention({ ...base, checklists: [c("joining", "done", "skipped")] }), []);
  const [item] = needsAttention({ ...base, checklists: [c("joining", "open"), c("joining", "open", "done"), c("leaving", "open"), c("joining", "done")] });
  assert.equal(item.title, "2 people are still joining");
  assert.equal(item.detail, "And 1 person who left has steps left.");
  assert.equal(needsAttention({ ...base, checklists: [c("leaving", "open")] })[0].title, "1 person who left has steps left");
});
