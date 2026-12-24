import assert from "node:assert/strict";
import test from "node:test";
import { meetingBlocked, meetingIcs, meetingLink, meetingTimes, outlookLink, isTeamsLink } from "../../web/components/portal-advanced/calendar-rules.ts";
import { defaultGrant } from "../department-policy.ts";

const exec = { admin: true, position: "president", department: "Executive" };
const commsVp = { admin: false, position: "vp", department: "Communications" };
const commsChair = { admin: false, position: "chair", department: "Communications" };

test("board meetings: executives only; department meetings: that department's VP", () => {
  assert.equal(meetingBlocked("board", exec, null), null);
  assert.match(meetingBlocked("board", commsVp, null)!, /executives/);
  assert.equal(meetingBlocked("department", commsVp, "Communications"), null);
  assert.equal(meetingBlocked("department", commsVp, "communications "), null, "department names match loosely");
  assert.match(meetingBlocked("department", commsVp, "Finance")!, /own department/);
  assert.match(meetingBlocked("department", commsChair, "Communications")!, /VP/);
  assert.equal(meetingBlocked("department", exec, "Finance"), null, "executives can set any department's meeting");
  assert.equal(meetingBlocked("individual", commsChair, "Communications"), null, "one-on-ones follow the calendar level");
});

test("meeting links must be https; Teams links are recognised", () => {
  assert.equal(meetingLink(""), null);
  assert.equal(meetingLink("http://teams.microsoft.com/x"), "bad");
  assert.equal(meetingLink("javascript:alert(1)"), "bad");
  assert.equal(meetingLink("https://teams.microsoft.com/l/meetup-join/abc"), "https://teams.microsoft.com/l/meetup-join/abc");
  assert.ok(isTeamsLink("https://teams.microsoft.com/l/meetup-join/abc"));
  assert.ok(!isTeamsLink("https://teams.microsoft.com.evil.example/x"));
});

const m = { id: 9, title: "Board meeting, January", due_on: "2027-01-12", end_on: null, start_time: "18:00", end_time: null, location: null, notes: "Agenda: budget; votes", meeting_url: "https://teams.microsoft.com/l/meetup-join/abc" };

test("an invitation carries Eastern times, the Teams link and two reminders", () => {
  assert.deepEqual(meetingTimes(m), { allDay: false, start: "2027-01-12T18:00:00", end: "2027-01-12T19:00:00" });
  const ics = meetingIcs(m, new Date("2026-12-23T00:00:00Z"));
  assert.match(ics, /DTSTART;TZID=America\/New_York:20270112T180000\r\n/);
  assert.match(ics, /DTEND;TZID=America\/New_York:20270112T190000\r\n/);
  assert.match(ics, /TRIGGER:-P1D/);
  assert.match(ics, /TRIGGER:-PT15M/);
  assert.match(ics, /DESCRIPTION:Join on Teams: https:\/\/teams.microsoft.com\/l\/meetup-join\/abc\\n\\nAgenda: budget\\; votes/);
  assert.match(ics, /LOCATION:Microsoft Teams/);
  const allDay = meetingIcs({ ...m, start_time: null });
  assert.match(allDay, /DTSTART;VALUE=DATE:20270112\r\nDTEND;VALUE=DATE:20270113/);
});

test("Add to Outlook fills in the title, times and Teams link", () => {
  const u = new URL(outlookLink(m));
  assert.equal(u.hostname, "outlook.office.com");
  assert.equal(u.searchParams.get("subject"), "Board meeting, January");
  assert.equal(u.searchParams.get("startdt"), "2027-01-12T18:00:00");
  assert.match(u.searchParams.get("body")!, /Join on Teams: https:\/\/teams/);
});

const member = (department: string, role = "officer") => ({ id: 5, role, active: 1, department, email: "a@drexel.edu", name: "A", title: null } as never);

test("the board can use Finance (own department), Votes and the calendar; advisors can't", () => {
  assert.deepEqual(defaultGrant(member("Finance"), "vp", "advanced-finance").scope, "all");
  assert.ok(defaultGrant(member("Finance"), "vp", "advanced-finance").actions.includes("approve"), "Finance VP manages Finance");
  assert.ok(!defaultGrant(member("Communications"), "vp", "advanced-finance").actions.includes("manage"), "others ask for spending, Finance decides");
  assert.ok(defaultGrant(member("Communications"), "chair", "advanced-finance").actions.includes("create"));
  assert.deepEqual(defaultGrant(member("Communications"), "member", "advanced-finance").actions, []);
  assert.deepEqual(defaultGrant(member("Communications"), "member", "advanced-motions").actions.sort(), ["edit", "view"], "everyone votes; nobody but admins creates votes");
  assert.ok(!defaultGrant(member("Communications"), "vp", "advanced-motions").actions.includes("create"));
  assert.ok(defaultGrant(member("Communications"), "vp", "advanced-calendar").actions.includes("manage"), "VPs can remove their department's dates");
  assert.ok(!defaultGrant(member("Communications"), "chair", "advanced-calendar").actions.includes("manage"));
  for (const page of ["advanced", "advanced-finance", "advanced-motions", "advanced-calendar", "training"])
    assert.deepEqual(defaultGrant(member("Advisors"), "advisor", page).actions, [], page);
  for (const page of ["advanced-training", "advanced-office", "advanced-tools"])
    assert.deepEqual(defaultGrant(member("Communications"), "vp", page).actions, [], page);
});
