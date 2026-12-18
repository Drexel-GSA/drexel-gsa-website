import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../http.ts";
import { buildRollup, type Report } from "../reports.ts";
import { easternToday, parsePublicRequest } from "../requests.ts";
import { cents, date, email, isDate, period, str } from "../validate.ts";

const throws400 = (fn: () => unknown, re?: RegExp) =>
  assert.throws(fn, (e: unknown) => e instanceof HttpError && e.status === 400 && (!re || re.test(e.message)));

test("str trims, enforces limits and rejects control characters", () => {
  assert.equal(str({ a: "  hi  " }, "a", { max: 5 }), "hi");
  assert.equal(str({ a: "   " }, "a", { max: 5 }), null);
  throws400(() => str({}, "org_name", { max: 5, required: true }), /Org name is required/);
  throws400(() => str({ a: "toolong" }, "a", { max: 3 }));
  throws400(() => str({ a: "bad\u0000" }, "a", { max: 10 }));
  throws400(() => str({ a: 5 }, "a", { max: 10 }));
  assert.equal(str({ a: "line1\nline2" }, "a", { max: 20 }), "line1\nline2");
});

test("email, date, period, cents", () => {
  assert.equal(email({ e: "A.B@Drexel.EDU" }, "e"), "a.b@drexel.edu");
  throws400(() => email({ e: "nope" }, "e"));
  throws400(() => email({ e: "a@b" }, "e"));
  assert.equal(isDate("2027-02-28"), true);
  assert.equal(isDate("2027-02-30"), false);
  throws400(() => date({ d: "02/03/2027" }, "d"));
  assert.equal(period("2027-01"), "2027-01");
  throws400(() => period("2027-13"));
  throws400(() => period(null));
  assert.equal(cents({ m: "$1,250.50" }, "m"), 125050);
  assert.equal(cents({ m: 12.345 }, "m"), 1235);
  throws400(() => cents({ m: -1 }, "m"));
  throws400(() => cents({ m: 999_999 }, "m", 1000));
});

test("public co-sponsorship request", () => {
  const ok = {
    kind: "cosponsor",
    org_name: "Graduate Chemistry Society",
    contact_name: "Ana",
    contact_email: "ana@drexel.edu",
    event_title: "Research mixer",
    event_date: "2027-03-01",
    expected_attendance: "80",
    funding_requested: "400",
    details: "Open to all graduate students, catered, in the GSA Lounge.",
  };
  const r = parsePublicRequest(ok, "2027-01-10");
  assert.equal(r.funding_requested_cents, 40000);
  assert.equal(r.expected_attendance, 80);
  throws400(() => parsePublicRequest({ ...ok, event_date: "2027-01-09" }, "2027-01-10"), /today or later/);
  throws400(() => parsePublicRequest({ ...ok, contact_email: "" }, "2027-01-10"));
  throws400(() => parsePublicRequest({ ...ok, kind: "other" }, "2027-01-10"));
  throws400(() => parsePublicRequest({ ...ok, funding_requested: 60000 }, "2027-01-10"));
});

test("public feedback needs only details", () => {
  const r = parsePublicRequest({ kind: "feedback", details: "More evening events please." }, "2027-01-10");
  assert.equal(r.kind, "feedback");
  assert.equal(r.contact_email, null);
  assert.equal(r.org_name, null);
  throws400(() => parsePublicRequest({ kind: "feedback", details: "short" }, "2027-01-10"));
});

test("easternToday uses Philadelphia time", () => {
  assert.equal(easternToday(new Date("2027-01-01T03:00:00Z")), "2026-12-31");
  assert.equal(easternToday(new Date("2027-01-01T06:00:00Z")), "2027-01-01");
});

test("rollup totals, missing departments and digest", () => {
  const base = { period: "2027-01", wins: null, blockers: null, submitted_by: "x@drexel.edu", updated_at: "" };
  const reports: Report[] = [
    { ...base, department: "Student Life", summary: "Two socials.", events_held: 2, attendance: 140, spend_cents: 123450, wins: "Full lounge." },
    { ...base, department: "Academic Affairs", summary: "Workshop series planned.", events_held: 1, attendance: null, spend_cents: null, blockers: "Room booking." },
  ];
  const r = buildRollup("2027-01", reports, ["Student Life", "Finance", "Academic Affairs", "Finance"]);
  assert.deepEqual(r.submitted, ["Academic Affairs", "Student Life"]);
  assert.deepEqual(r.missing, ["Finance"]);
  assert.deepEqual(r.totals, { events_held: 3, attendance: 140, spend_cents: 123450 });
  assert.match(r.markdown, /^# GSA department updates: January 2027/);
  assert.match(r.markdown, /2 of 3 departments reported\. 3 events, 140 attendees, \$1,234\.50 spent\./);
  assert.match(r.markdown, /Not yet reported: Finance\./);
  assert.match(r.markdown, /\*\*Blockers:\*\* Room booking\./);
});

