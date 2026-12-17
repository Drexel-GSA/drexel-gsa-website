import assert from "node:assert/strict";
import { test } from "node:test";
import { fromNow, needsAttention, placeFlags, search, type Hit } from "../../web/components/portal/home-data.ts";
import type { Member } from "../../web/components/portal/api.ts";

const member = (id: number, department: string | null, title: string | null, active = 1): Member => ({
  id, email: `m${id}@example.com`, name: `Member ${id}`, role: "officer", department, title, active, offboarded_at: null,
  photo: "v1", fun: null, fun_fact: null, college: "School of Engineering", level: "MS", graduation: "Spring 2027",
});
const module = (id: number, required: number) => ({ id, slug: `m${id}`, title: `Module ${id}`, description: null, url: null, required });
const base = {
  today: "2026-12-17",
  departments: ["Executive", "Finance", "Student Life"],
  members: [member(1, "Finance", "Co-Chair"), member(2, "Student Life", "Chair")],
  openGrants: [],
  training: { modules: [module(1, 1), module(2, 0)], matrix: { members: [{ id: 1, name: "Member 1", department: "Finance" }], completions: [{ member_id: 1, module_id: 1 }] } },
  deadlines: [{ title: "Today", due_on: "2026-12-17" }],
  newRequests: 0,
};

test("nothing to report when everything is in order", () => {
  assert.deepEqual(needsAttention(base), []);
});

test("a chair who left, or a VP, does not count as a chair", () => {
  const items = needsAttention({ ...base, members: [member(1, "Finance", "Chair", 0), member(2, "Student Life", "Vice President")] });
  assert.equal(items[0].title, "2 departments have no chair listed");
  assert.equal(items[0].detail, "Finance and Student Life.");
});

test("former members with open access are counted once each; current members are ignored", () => {
  const grant = (member_id: number, member_active: number, system: string) => ({ member_id, member_name: "x", member_active, system });
  const [item] = needsAttention({ ...base, openGrants: [grant(9, 0, "Notion"), grant(9, 0, "DragonLink"), grant(1, 1, "GitHub")] });
  assert.equal(item.title, "1 former member may still have access");
  assert.equal(item.detail, "Confirm it is closed: DragonLink and Notion.");
});

test("past dates, unfinished required training and new requests are listed", () => {
  const items = needsAttention({
    ...base,
    deadlines: [{ title: "Return card", due_on: "2026-12-16" }],
    training: { ...base.training, matrix: { ...base.training.matrix, completions: [{ member_id: 1, module_id: 2 }] } },
    newRequests: 3,
  });
  assert.deepEqual(items.map((i) => i.section), ["calendar", "training", "requests"]);
});

test("search needs every word and puts title matches first", () => {
  const hit = (title: string, detail: string): Hit => ({ kind: "Resource", title, detail, section: "resources" });
  const items = [hit("Buy something", "event purchases and forms"), hit("Submit an event form", "DragonLink")];
  assert.deepEqual(search("event form", items).map((h) => h.title), ["Submit an event form", "Buy something"]);
  assert.deepEqual(search("event ski", items), []);
  assert.deepEqual(search("  ", items), []);
});

test("dates read the way people say them", () => {
  const say = (d: string) => fromNow("2026-12-17", d);
  assert.deepEqual(["2026-12-17", "2026-12-18", "2026-12-30", "2027-01-06", "2026-12-16"].map(say), ["today", "tomorrow", "in 13 days", "in 3 weeks", "yesterday"]);
});

test("horizon labels never overlap, and dates outside the window are left off", () => {
  const items = ["2027-01-21", "2026-12-18", "2027-01-15", "2026-12-18", "2027-01-22", "2026-12-01", "2027-06-01"].map((due_on) => ({ due_on }));
  const flags = placeFlags(items, { today: "2026-12-17", days: 70, width: 700, labelWidth: () => 200 });
  assert.equal(flags.length, 5);
  for (const [i, a] of flags.entries()) for (const b of flags.slice(i + 1)) assert.ok(a.x + 200 <= b.x || b.row > a.row, `${a.item.due_on} and ${b.item.due_on}`);
  assert.equal(flags[0].row, 0);
});

test("profiles missing a photo or program are listed; people who left are not", () => {
  const items = needsAttention({ ...base, members: [{ ...member(1, "Finance", "Chair"), photo: null }, member(2, "Student Life", "Chair"), { ...member(3, "Finance", "Chair", 0), photo: null }] });
  assert.deepEqual(items.map((i) => [i.title, i.detail]), [["1 profile isn't finished", "Still missing: photo."]]);
});
