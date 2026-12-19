import assert from "node:assert/strict";
import { test } from "node:test";
import type { Entry } from "../../web/components/portal-advanced/calendar-rules.ts";
import { readEntry } from "../advanced/calendar.ts";
import { changedInNotion, fromPage, local, toProps, type CalendarPage } from "../advanced/notion-calendar.ts";

const e = (over: Partial<Entry>): Entry => ({
  id: 12, title: "Winter Grad Chill", kind: "event", category: "events", due_on: "2026-12-04", end_on: null, start_time: "17:00", end_time: "19:30",
  location: "GSA lounge", stage: "approved", status: null, event_id: null, department: "Student Life", owner_email: "sl@drexel.edu", notes: "Bring the speaker.", done_at: null, created_by: "x", ...over,
});

/** What Notion sends back for the properties we wrote. */
function echo(props: ReturnType<typeof toProps>): CalendarPage {
  const t = (s: { text: { content: string } }[]) => s.map((x) => ({ plain_text: x.text.content }));
  return {
    id: "p1",
    last_edited_time: "2026-12-18T01:00:00.000Z",
    properties: {
      Name: { type: "title", title: t(props.Name.title) },
      When: { type: "date", date: { start: props.When.date.start, end: props.When.date.end, time_zone: props.When.date.time_zone ?? null } },
      Kind: { type: "select", select: props.Kind.select },
      Stage: { type: "select", select: props.Stage.select },
      Status: { type: "select", select: props.Status.select },
      "Assigned to": { type: "rich_text", rich_text: t(props["Assigned to"].rich_text) },
      "For event": { type: "relation", relation: props["For event"].relation },
      Department: { type: "select", select: props.Department.select },
      Category: { type: "select", select: props.Category.select },
      Location: { type: "rich_text", rich_text: t(props.Location.rich_text) },
      Owner: { type: "email", email: props.Owner.email },
      Notes: { type: "rich_text", rich_text: t(props.Notes.rich_text) },
      Done: { type: "checkbox", checkbox: props.Done.checkbox },
      "Portal ID": { type: "number", number: props["Portal ID"].number },
    },
  };
}

test("a portal date goes to Notion and comes back unchanged", () => {
  for (const entry of [
    e({}),
    e({ kind: "deadline", stage: null, category: "finance", department: null, start_time: null, end_time: null, location: null, notes: null, owner_email: null }),
    e({ title: "Ski trip", due_on: "2027-01-30", end_on: "2027-01-31", start_time: null, end_time: null }),
    e({ title: "Retreat", due_on: "2027-03-05", end_on: "2027-03-06", start_time: "09:00", end_time: null }),
    e({ title: "Overnight", due_on: "2027-03-05", end_on: "2027-03-06", start_time: "20:00", end_time: "08:00" }),
  ]) {
    const props = toProps(entry);
    const back = fromPage(echo(props));
    assert.equal(back.portalId, 12);
    const v = readEntry(back.body, null);
    for (const k of ["title", "kind", "category", "stage", "department", "due_on", "end_on", "start_time", "end_time", "location", "owner_email", "notes"] as const) assert.equal(v[k], entry[k], `${entry.title}: ${k}`);
  }
  assert.equal(toProps(e({})).When.date.time_zone, "America/New_York");
  assert.equal(toProps(e({ department: null })).Department.select.name, "Whole board");
  assert.equal(toProps(e({ stage: "submitted" })).Stage.select?.name, "Form submitted");
});

test("Notion times are read as Eastern time", () => {
  assert.deepEqual(local("2027-01-30"), { day: "2027-01-30", time: null });
  assert.deepEqual(local("2027-01-30T17:00:00.000-05:00"), { day: "2027-01-30", time: "17:00" });
  assert.deepEqual(local("2027-01-30T22:00:00.000Z"), { day: "2027-01-30", time: "17:00" });
  assert.deepEqual(local("2027-07-04T02:30:00.000Z"), { day: "2027-07-03", time: "22:30" }, "summer time, and the day before");
  assert.deepEqual(local("2027-01-30T17:00:00.000", "America/New_York"), { day: "2027-01-30", time: "17:00" });
  assert.deepEqual(local("2027-01-30T17:00:00.000", "UTC"), { day: "2027-01-30", time: "12:00" });
});

test("pages made in Notion get sensible defaults, and odd values are caught", () => {
  const blank = (props: CalendarPage["properties"]): CalendarPage => ({ id: "n", last_edited_time: "2026-12-18T01:00:00.000Z", properties: props });
  const p = fromPage(blank({ Name: { type: "title", title: [{ plain_text: "Bake sale" }] }, When: { type: "date", date: { start: "2027-02-10", end: null } }, Stage: { type: "select", select: { name: "idea" } } }));
  assert.equal(p.portalId, null);
  const v = readEntry(p.body, null);
  assert.deepEqual([v.kind, v.stage, v.category, v.department], ["event", "idea", "events", null], "a stage means it's an event");
  const plain = readEntry(fromPage(blank({ Name: { type: "title", title: [{ plain_text: "Budget due" }] }, When: { type: "date", date: { start: "2027-02-10", end: null } } })).body, null);
  assert.deepEqual([plain.kind, plain.category, plain.stage], ["deadline", "other", null]);
  assert.throws(() => readEntry(fromPage(blank({ Name: { type: "title", title: [{ plain_text: "No date" }] } })).body, null), /Due on|required|date/i);
  assert.throws(() => readEntry(fromPage(blank({ When: { type: "date", date: { start: "2027-02-10", end: null } } })).body, null), /required/i, "no title");
  assert.equal(fromPage(blank({ Done: { type: "checkbox", checkbox: true } })).done, true);
  assert.notEqual(fromPage(blank({ Location: { type: "rich_text", rich_text: [{ plain_text: "A" }] } })).hash, fromPage(blank({ Location: { type: "rich_text", rich_text: [{ plain_text: "B" }] } })).hash, "any change is noticed");
});

test("only the details changed in Notion are brought in", () => {
  const before = fromPage(echo(toProps(e({}))));
  const after = fromPage(echo(toProps(e({ location: "LeBow", done_at: "2026-12-05T00:00:00Z" }))));
  const c = changedInNotion(before.hash, after);
  assert.deepEqual(Object.keys(c.body), ["location"]);
  assert.equal(c.done, true);
  assert.equal(changedInNotion(after.hash, after).done, null, "nothing changed");
  assert.deepEqual(Object.keys(changedInNotion(after.hash, after).body), []);
  assert.equal(Object.keys(changedInNotion(null, after).body).length, 15, "never synced: take everything");
});

test("a task goes to Notion with its people and event, and comes back", () => {
  const task = e({ kind: "task", stage: null, status: "doing", event_id: 3, title: "Book the DJ", start_time: null, end_time: null, location: null });
  const props = toProps(task, { assigned: "Alex Rivera, Sam Lee", eventPage: "abc-123" });
  assert.equal(props.Kind.select.name, "Task");
  assert.equal(props.Status.select?.name, "In progress");
  assert.equal(props.Stage.select, null);
  assert.deepEqual(props["For event"].relation, [{ id: "abc-123" }]);
  const back = fromPage(echo(props));
  assert.equal(back.body.assigned, "Alex Rivera, Sam Lee");
  assert.equal(back.body.event_page, "abc123", "page ids are compared without dashes");
  const v = readEntry(back.body, null);
  assert.equal(v.kind, "task");
  assert.equal(v.status, "doing");
  assert.equal(v.stage, null);
  // Events never send people or an event link, even if given some.
  const ev = toProps(e({}), { assigned: "Alex Rivera", eventPage: "abc" });
  assert.deepEqual(ev["Assigned to"].rich_text, []);
  assert.deepEqual(ev["For event"].relation, []);
  assert.equal(ev.Status.select, null);
  // A done task is ticked in Notion; a page with only a status is read as a task.
  assert.equal(toProps(e({ kind: "task", stage: null, status: "done" })).Done.checkbox, true);
  const page = echo(toProps(e({ kind: "task", stage: null, status: "todo" })));
  page.properties.Kind = { type: "select", select: null };
  assert.equal(fromPage(page).body.kind, "task");
});

test("a hash saved before tasks existed doesn't make every date look changed", () => {
  const page = echo(toProps(e({})));
  const parsed = fromPage(page);
  const [body, done] = JSON.parse(parsed.hash);
  for (const k of ["status", "assigned", "event_page"]) delete body[k];
  const old = JSON.stringify([body, done]);
  assert.notEqual(old, parsed.hash);
  const diff = changedInNotion(old, parsed);
  assert.deepEqual([Object.keys(diff.body), diff.done], [[], null]);
});
