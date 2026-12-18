// End-to-end checks against a running local stack (npm run dev:full, then npm run test:e2e).
// Uses the localhost-only dev sign-in: the x-dev-email header picks who is signed in.
// Safe to re-run: it creates uniquely named records each time.
import assert from "node:assert/strict";

const BASE = process.env.E2E_BASE ?? "http://localhost:8788";
const ADMIN = process.env.E2E_ADMIN ?? "admin@drexel.edu";
const run = Date.now().toString(36);
const officer = `officer-${run}@drexel.edu`;
const outsider = `outsider-${run}@drexel.edu`;

async function call(path, { as = ADMIN, method = "GET", body, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "x-dev-email": as, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

const steps = [];
async function step(name, fn) {
  try {
    await fn();
    steps.push(["ok", name]);
    console.log(`✔ ${name}`);
  } catch (err) {
    steps.push(["fail", name]);
    console.log(`✖ ${name}\n  ${err.message}`);
  }
}

let officerId;
let requestId;
let deadlineId;
let grantId;
const month = new Date().toISOString().slice(0, 7);
const future = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);

await step("admin signs in", async () => {
  const r = await call("/api/portal/me");
  assert.equal(r.status, 200);
  assert.equal(r.data.member.role, "admin");
});

await step("someone not on the roster is refused (403)", async () => {
  const r = await call("/api/portal/me", { as: outsider });
  assert.equal(r.status, 403);
  assert.match(r.data.error, /isn't on the GSA board roster/);
});

await step("admin adds an officer", async () => {
  const r = await call("/api/portal/members", { method: "POST", body: { email: officer, name: "Test Officer", department: `Dept ${run}` } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  officerId = r.data.member.id;
  assert.equal((await call("/api/portal/members", { method: "POST", body: { email: officer, name: "Dup" } })).status, 409);
});

await step("officer can sign in but can't do admin things", async () => {
  assert.equal((await call("/api/portal/me", { as: officer })).data.member.role, "officer");
  assert.equal((await call("/api/portal/members", { as: officer, method: "POST", body: { email: `x-${run}@drexel.edu`, name: "X" } })).status, 403);
  assert.equal((await call("/api/portal/audit", { as: officer })).status, 403);
});

await step("cross-site writes are refused", async () => {
  const r = await call("/api/portal/deadlines", { method: "POST", headers: { origin: "https://evil.example" }, body: { title: "x", category: "other", due_on: future } });
  assert.equal(r.status, 403);
});

await step("non-JSON writes are refused (415)", async () => {
  const res = await fetch(`${BASE}/api/portal/deadlines`, { method: "POST", headers: { "x-dev-email": ADMIN, "content-type": "text/plain" }, body: "x" });
  assert.equal(res.status, 415);
});

await step("access register: grant, list open, revoke", async () => {
  const g = await call("/api/portal/access", { method: "POST", body: { member_id: officerId, system: "Sanity Studio", level: "Editor" } });
  assert.equal(g.status, 201, JSON.stringify(g.data));
  grantId = g.data.grant.id;
  await call("/api/portal/access", { method: "POST", body: { member_id: officerId, system: "DragonLink", level: "Officer" } });
  const open = await call(`/api/portal/access?member_id=${officerId}&open=1`);
  assert.equal(open.data.grants.length, 2);
  const rv = await call(`/api/portal/access/${grantId}`, { method: "PATCH", body: { revoked: true, notes: "Removed in Sanity" } });
  assert.equal(rv.status, 200);
  assert.ok(rv.data.grant.revoked_at);
  assert.equal((await call(`/api/portal/access/${grantId}`, { method: "PATCH", body: { revoked: true } })).status, 409);
});

await step("public co-sponsorship request (no sign-in) is stored", async () => {
  const res = await fetch(`${BASE}/api/requests`, {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": `203.0.113.${run.length}` },
    body: JSON.stringify({
      kind: "cosponsor",
      org_name: `Test Org ${run}`,
      contact_name: "Ana",
      contact_email: "ana@drexel.edu",
      event_title: "Research mixer",
      event_date: future,
      expected_attendance: 60,
      funding_requested: "350",
      details: "Open to all graduate students, catered, in the GSA Lounge.",
    }),
  });
  const data = await res.json();
  assert.equal(res.status, 201, JSON.stringify(data));
  assert.match(data.reference, /^GSA-\d{5}$/);
  requestId = Number(data.reference.slice(4));
});

await step("public form validates input and ignores honeypot bots", async () => {
  const bad = await fetch(`${BASE}/api/requests`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "cosponsor" }) });
  assert.equal(bad.status, 400);
  const bot = await fetch(`${BASE}/api/requests`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "feedback", details: "spam spam spam", website: "x" }) });
  assert.equal(bot.status, 202);
});

await step("officer triages the request; approval needs a decision note", async () => {
  const list = await call("/api/portal/requests?status=open", { as: officer });
  assert.ok(list.data.requests.some((r) => r.id === requestId));
  const noNote = await call(`/api/portal/requests/${requestId}`, { as: officer, method: "PATCH", body: { status: "approved" } });
  assert.equal(noNote.status, 400);
  const ok = await call(`/api/portal/requests/${requestId}`, {
    as: officer,
    method: "PATCH",
    body: { status: "approved", owner_email: officer, decision_note: "Tier 3 collaboration event", funding_approved: 175 },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.request.funding_approved_cents, 17500);
  const one = await call(`/api/portal/requests/${requestId}`);
  assert.ok(one.data.history.some((h) => h.action === "update"));
});

await step("admin removes personal details after closing", async () => {
  assert.equal((await call(`/api/portal/requests/${requestId}`, { as: officer, method: "DELETE" })).status, 403);
  assert.equal((await call(`/api/portal/requests/${requestId}`, { method: "DELETE" })).status, 200);
  const one = await call(`/api/portal/requests/${requestId}`);
  assert.equal(one.data.request.contact_email, null);
  assert.equal(one.data.request.details, "[removed]");
});

await step("officer reports for own department only; rollup lists it", async () => {
  const mine = await call("/api/portal/reports", {
    as: officer,
    method: "POST",
    body: { period: month, summary: "Ran two socials this month.", events_held: 2, attendance: 90, spend: "410.25" },
  });
  assert.equal(mine.status, 200, JSON.stringify(mine.data));
  const other = await call("/api/portal/reports", { as: officer, method: "POST", body: { period: month, department: "Finance", summary: "Not mine to report." } });
  assert.equal(other.status, 403);
  const again = await call("/api/portal/reports", { as: officer, method: "POST", body: { period: month, summary: "Updated: ran three socials.", events_held: 3 } });
  assert.equal(again.data.report.events_held, 3);
  const roll = await call(`/api/portal/reports/rollup?period=${month}`);
  assert.ok(roll.data.submitted.includes(`Dept ${run}`));
  assert.match(roll.data.markdown, /Updated: ran three socials\./);
});

await step("training: complete, see in admin matrix, undo", async () => {
  assert.equal((await call("/api/portal/training/sorc-card/complete", { as: officer, method: "POST" })).status, 200);
  const mine = await call("/api/portal/training", { as: officer });
  assert.equal(mine.data.matrix, null);
  assert.equal(mine.data.completed.length, 1);
  const admin = await call("/api/portal/training");
  assert.ok(admin.data.matrix.completions.some((c) => c.member_id === officerId));
  assert.equal((await call("/api/portal/training/sorc-card/complete", { as: officer, method: "POST", body: { member_id: 1 } })).status, 403);
  assert.equal((await call("/api/portal/training/nope/complete", { as: officer, method: "POST" })).status, 404);
  assert.equal((await call("/api/portal/training/sorc-card/complete", { as: officer, method: "DELETE" })).status, 200);
});

await step("calendar: levels decide who changes what; events have times and stages", async () => {
  const dept = `Dept ${run}`;
  // A department with no level set manages its own dates, and only those.
  assert.equal((await call("/api/portal/deadlines", { as: officer, method: "POST", body: { title: "Not mine", category: "finance", due_on: future, department: "Finance" } })).status, 403);
  assert.equal((await call("/api/portal/deadlines", { as: officer, method: "POST", body: { title: "Whole board", category: "other", due_on: future } })).status, 403);
  const d = await call("/api/portal/deadlines", { as: officer, method: "POST", body: { title: `Return SORC card ${run}`, category: "finance", due_on: future, department: dept } });
  assert.equal(d.status, 201, JSON.stringify(d.data));
  deadlineId = d.data.deadline.id;
  assert.equal(d.data.deadline.kind, "deadline");
  assert.equal((await call("/api/portal/deadlines", { method: "POST", body: { title: "x", category: "money", due_on: future } })).status, 400);
  const ev = await call("/api/portal/deadlines", { as: officer, method: "POST", body: { title: `Grad chill ${run}`, kind: "event", category: "events", due_on: future, start_time: "17:00", end_time: "19:30", location: "GSA lounge", department: dept } });
  assert.equal(ev.status, 201, JSON.stringify(ev.data));
  assert.deepEqual([ev.data.deadline.stage, ev.data.deadline.start_time, ev.data.deadline.location], ["planning", "17:00", "GSA lounge"]);
  assert.equal((await call(`/api/portal/deadlines/${ev.data.deadline.id}`, { as: officer, method: "PATCH", body: { department: "Finance" } })).status, 403, "can't move it out of your department");
  const staged = await call(`/api/portal/deadlines/${ev.data.deadline.id}`, { as: officer, method: "PATCH", body: { stage: "done" } });
  assert.ok(staged.data.deadline.done_at, "the Done stage marks it done");
  const done = await call(`/api/portal/deadlines/${deadlineId}`, { as: officer, method: "PATCH", body: { done: true } });
  assert.ok(done.data.deadline.done_at);
  assert.equal(done.data.deadline.department, dept); // untouched fields keep their value
  const open = await call("/api/portal/deadlines");
  assert.ok(!open.data.deadlines.some((x) => x.id === deadlineId), "Home sees only what's ahead");
  const every = await call("/api/portal/deadlines?all=1", { as: officer });
  assert.equal(every.data.level, "own");
  assert.equal(every.data.deadlines.find((x) => x.id === deadlineId).can, true);

  // Someone with no department can look but not change.
  const other = `other-${run}@drexel.edu`;
  await call("/api/portal/members", { method: "POST", body: { email: other, name: "Other" } });
  assert.equal((await call(`/api/portal/deadlines/${deadlineId}`, { as: other, method: "DELETE" })).status, 403);
  assert.equal((await call("/api/portal/deadlines?all=1", { as: other })).data.deadlines.find((x) => x.id === deadlineId).can, false);

  // Admins set levels in Manage -> Calendar control.
  assert.equal((await call("/api/portal/calendar/levels", { as: officer })).status, 403);
  assert.equal((await call("/api/portal/calendar/levels", { as: officer, method: "PUT", body: { department: dept, level: "all" } })).status, 403);
  assert.equal((await call("/api/portal/calendar/levels", { method: "PUT", body: { department: dept, level: "everything" } })).status, 400);
  assert.equal((await call("/api/portal/calendar/levels", { method: "PUT", body: { department: dept, level: "view" } })).status, 200);
  assert.equal((await call(`/api/portal/deadlines/${deadlineId}`, { as: officer, method: "PATCH", body: { title: "x" } })).status, 403, "view only now");
  assert.equal((await call("/api/portal/calendar/levels", { method: "PUT", body: { member_id: officerId, level: "all" } })).status, 200);
  assert.equal((await call("/api/portal/deadlines", { as: officer, method: "POST", body: { title: `Board retreat ${run}`, category: "other", due_on: future } })).status, 201, "a person's level beats the department's");
  const levels = (await call("/api/portal/calendar/levels")).data;
  assert.equal(levels.departments.find((x) => x.department === dept).level, "view");
  assert.equal(levels.people.find((p) => p.id === officerId).level, "all");
  await call("/api/portal/calendar/levels", { method: "PUT", body: { member_id: officerId, level: null } });
  await call("/api/portal/calendar/levels", { method: "PUT", body: { department: dept, level: null } });
  assert.equal((await call(`/api/portal/deadlines/${deadlineId}`, { as: officer, method: "DELETE" })).status, 200, "back to own department");
});

await step("calendar: tasks are assigned to people, belong to events, and their people can move them along", async () => {
  const dept = `Tasks ${run}`;
  const helper = `helper-${run}@drexel.edu`;
  const h = await call("/api/portal/members", { method: "POST", body: { email: helper, name: "Helper Person", department: "Somewhere Else" } });
  const helperId = h.data.member?.id;
  assert.ok(helperId, JSON.stringify(h.data));
  const ev = await call("/api/portal/deadlines", { method: "POST", body: { title: `Spring formal ${run}`, kind: "event", category: "events", due_on: future, department: dept } });
  const eventId = ev.data.deadline.id;
  const dl = await call("/api/portal/deadlines", { method: "POST", body: { title: `Budget ${run}`, category: "finance", due_on: future, department: dept } });
  // A task: a status instead of a stage, people, and the event it's for.
  assert.equal((await call("/api/portal/deadlines", { method: "POST", body: { title: "x", kind: "task", category: "events", due_on: future, assignees: [999999] } })).status, 400, "only board members");
  assert.equal((await call("/api/portal/deadlines", { method: "POST", body: { title: "x", kind: "task", category: "events", due_on: future, event_id: dl.data.deadline.id } })).status, 400, "only events have tasks");
  const t = await call("/api/portal/deadlines", { method: "POST", body: { title: `Book the DJ ${run}`, kind: "task", category: "events", due_on: future, department: dept, event_id: eventId, assignees: [helperId, officerId], stage: "approved" } });
  assert.equal(t.status, 201, JSON.stringify(t.data));
  const taskId = t.data.deadline.id;
  assert.deepEqual([t.data.deadline.kind, t.data.deadline.status, t.data.deadline.stage, t.data.deadline.event_id], ["task", "todo", null, eventId]);
  assert.deepEqual(t.data.deadline.assignees.map((p) => p.id).sort(), [helperId, officerId].sort());
  const seen = (await call("/api/portal/deadlines?all=1", { as: helper })).data;
  const mine = seen.deadlines.find((x) => x.id === taskId);
  assert.equal(mine.can, false, "not their department");
  assert.equal(mine.can_status, true, "but it's their task");
  assert.ok(seen.people.some((p) => p.id === helperId), "people to assign come with the calendar");
  // The person assigned can move it along, but not change anything else.
  assert.equal((await call(`/api/portal/deadlines/${taskId}`, { as: helper, method: "PATCH", body: { title: "Mine now" } })).status, 403);
  assert.equal((await call(`/api/portal/deadlines/${taskId}`, { as: helper, method: "PATCH", body: { status: "doing", assignees: [helperId] } })).status, 403, "status only");
  assert.equal((await call(`/api/portal/deadlines/${taskId}`, { as: helper, method: "PATCH", body: { status: "doing" } })).data.deadline.status, "doing");
  const done = await call(`/api/portal/deadlines/${taskId}`, { as: helper, method: "PATCH", body: { status: "done" } });
  assert.ok(done.data.deadline.done_at, "Done status marks it done");
  const reopened = await call(`/api/portal/deadlines/${taskId}`, { as: helper, method: "PATCH", body: { done: false } });
  assert.deepEqual([reopened.data.deadline.status, reopened.data.deadline.done_at], ["todo", null]);
  // Someone not assigned and outside the department can't.
  const outsider = `outsider-${run}@drexel.edu`;
  await call("/api/portal/members", { method: "POST", body: { email: outsider, name: "Outsider", department: "Somewhere Else" } });
  assert.equal((await call(`/api/portal/deadlines/${taskId}`, { as: outsider, method: "PATCH", body: { status: "done" } })).status, 403);
  // Changing who's on it; removing someone takes away their say.
  assert.deepEqual((await call(`/api/portal/deadlines/${taskId}`, { method: "PATCH", body: { assignees: [officerId] } })).data.deadline.assignees.map((p) => p.id), [officerId]);
  assert.equal((await call(`/api/portal/deadlines/${taskId}`, { as: helper, method: "PATCH", body: { status: "doing" } })).status, 403);
  // Deleting the event keeps its task, unlinked.
  assert.equal((await call(`/api/portal/deadlines/${eventId}`, { method: "DELETE" })).status, 200);
  const left = (await call("/api/portal/deadlines?all=1")).data.deadlines.find((x) => x.id === taskId);
  assert.equal(left.event_id, null);
  // A task that becomes a deadline loses its people and status.
  const changed = await call(`/api/portal/deadlines/${taskId}`, { method: "PATCH", body: { kind: "deadline" } });
  assert.equal(changed.data.deadline.status, null);
  assert.ok(!changed.data.deadline.assignees, "not a task any more");
  assert.equal((await call(`/api/portal/deadlines/${taskId}`, { method: "DELETE" })).status, 200);
  await call(`/api/portal/deadlines/${dl.data.deadline.id}`, { method: "DELETE" });
});

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(500).fill(7)]);
const put = (id, kind, body, as) => fetch(`${BASE}/api/portal/members/${id}/files/${kind}`, { method: "PUT", body, headers: { "x-dev-email": as, "content-type": "application/octet-stream", "x-file-name": "r%C3%A9sum%C3%A9.pdf" } });
const get = (id, kind, as) => fetch(`${BASE}/api/portal/members/${id}/files/${kind}`, { headers: { "x-dev-email": as } });
const peer = `peer-${run}@drexel.edu`;

await step("profile: people edit their own, private details stay private", async () => {
  await call("/api/portal/members", { method: "POST", body: { email: peer, name: "Peer" } });
  const path = `/api/portal/members/${officerId}/profile`;
  assert.equal((await call(path, { as: officer, method: "PATCH", body: { hobbies: "Chess", dietary: "Vegetarian", phone: "(215) 555-0123", dob: "1999-02-03" } })).status, 200);
  assert.ok(!("dob" in (await call(path, { as: officer })).data.profile), "birthdays are not kept");
  assert.equal((await call(path, { as: officer, method: "PATCH", body: { graduation: "Spring 2030" } })).status, 403);
  assert.equal((await call(path, { as: peer, method: "PATCH", body: { hobbies: "x" } })).status, 403);
  assert.equal((await call(path, { method: "PATCH", body: { graduation: "June 2027", college: "School of Engineering" } })).data.profile.graduation, "Spring 2027");
  const seen = (await call(path, { as: peer })).data;
  assert.equal(seen.profile.hobbies, "Chess");
  for (const f of ["phone", "dietary", "shirt", "coop"]) assert.ok(!(f in seen.profile), f);
  assert.equal((await call(path, { as: officer })).data.profile.dietary, "Vegetarian");
  const roster = JSON.stringify((await call("/api/portal/members", { as: peer })).data);
  assert.ok(roster.includes("School of Engineering") && !roster.includes("Vegetarian") && !roster.includes("555-0123"));
  const log = JSON.stringify((await call("/api/portal/audit")).data);
  assert.ok(!log.includes("Vegetarian") && !log.includes("1999-02-03"), "the log never holds private values");
});

await step("headshot and resume: saved, checked by contents, resume private", async () => {
  assert.equal((await put(officerId, "photo", jpeg, officer)).status, 200);
  const back = await get(officerId, "photo", peer);
  assert.equal(back.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(new Uint8Array(await back.arrayBuffer()), jpeg);
  assert.equal((await put(officerId, "photo", "<svg onload=alert(1)>", officer)).status, 415);
  assert.equal((await put(officerId, "photo", jpeg, peer)).status, 403);
  const pdf = new Uint8Array(1_850_000).fill(32);
  pdf.set(new TextEncoder().encode("%PDF-1.7"));
  assert.equal((await put(officerId, "resume", pdf, officer)).status, 200);
  assert.equal((await put(officerId, "resume", new Uint8Array(2_000_000), officer)).status, 413);
  assert.equal((await get(officerId, "resume", peer)).status, 403);
  const own = await get(officerId, "resume", officer);
  assert.equal((await own.arrayBuffer()).byteLength, pdf.length);
  assert.match(own.headers.get("content-disposition"), /^attachment/);
  assert.ok((await call("/api/portal/members")).data.members.find((m) => m.id === officerId).photo);
});

await step("only admins can use the Notion import", async () => {
  assert.equal((await call("/api/portal/notion", { as: peer })).status, 403);
  assert.equal((await call("/api/portal/notion", { as: peer, method: "POST", body: { page_id: "a".repeat(32) } })).status, 403);
});

await step("fun fact and fun picture: optional, shown to the board", async () => {
  const path = `/api/portal/members/${officerId}/profile`;
  assert.equal((await call(path, { as: officer, method: "PATCH", body: { fun_fact: "Has climbed three volcanoes." } })).status, 200);
  assert.equal((await call(path, { as: officer, method: "PATCH", body: { fun_fact: "x".repeat(301) } })).status, 400);
  assert.equal((await put(officerId, "fun", jpeg, officer)).status, 200);
  assert.equal((await put(officerId, "fun", "%PDF-1.7", officer)).status, 415);
  assert.equal((await put(officerId, "fun", jpeg, peer)).status, 403);
  assert.equal((await get(officerId, "fun", peer)).status, 200);
  const me = (await call("/api/portal/members", { as: peer })).data.members.find((m) => m.id === officerId);
  assert.equal(me.fun_fact, "Has climbed three volcanoes.");
  assert.ok(me.fun);
  assert.equal((await call(`/api/portal/members/${officerId}/files/fun`, { as: officer, method: "DELETE" })).status, 200);
  assert.equal((await call("/api/portal/members", { as: peer })).data.members.find((m) => m.id === officerId).fun, null);
});

await step("chairs see the roster only: no one else's access, personal details or advisors", async () => {
  assert.equal((await call(`/api/portal/access?member_id=${officerId}`, { as: peer })).status, 403);
  const own = await call("/api/portal/access", { as: peer });
  assert.equal(own.status, 200);
  assert.ok(own.data.grants.every((g) => g.member_email === peer), "a chair's list holds only their own access");
  assert.equal((await call(`/api/portal/access?member_id=${officerId}`, { as: officer })).status, 200);
  assert.equal((await call("/api/portal/members/private", { as: peer })).status, 403);
  assert.equal((await call("/api/portal/advisors", { as: peer })).status, 403);
  assert.equal((await call("/api/portal/advisors", { as: peer, method: "POST", body: { name: "X" } })).status, 403);
  const priv = (await call("/api/portal/members/private")).data.people.find((p) => p.id === officerId);
  assert.equal(priv.phone, "(215) 555-0123");
  assert.equal(priv.whatsapp, 0);
  await call("/api/portal/access", { method: "POST", body: { member_id: officerId, system: "WhatsApp community" } });
  assert.equal((await call("/api/portal/members/private")).data.people.find((p) => p.id === officerId).whatsapp, 1);
});

await step("advisors: admins add, edit and retire them", async () => {
  assert.equal((await call("/api/portal/advisors", { method: "POST", body: { title: "No name" } })).status, 400);
  const r = await call("/api/portal/advisors", { method: "POST", body: { name: `Advisor ${run}`, email: `adv-${run}@drexel.edu`, handles: "Office keys" } });
  assert.equal(r.status, 201);
  const id = r.data.id;
  assert.equal((await call(`/api/portal/advisors/${id}`, { method: "PATCH", body: { title: "Associate Dean", active: false } })).status, 200);
  const a = (await call("/api/portal/advisors")).data.advisors.find((x) => x.id === id);
  assert.equal(a.title, "Associate Dean");
  assert.equal(a.active, 0);
  assert.equal((await call(`/api/portal/advisors/${id}`, { as: peer, method: "PATCH", body: { name: "Y" } })).status, 403);
});

await step("training builder: drafts stay hidden, quizzes are marked on the server, redo resets", async () => {
  const slug = `quiz-${run}`;
  const made = await call("/api/portal/training", { method: "POST", body: { title: `Quiz ${run}`, required: true, departments: "Nowhere" } });
  assert.equal(made.status, 201, JSON.stringify(made.data));
  assert.equal(made.data.module.slug, slug);
  assert.equal((await call("/api/portal/training", { as: peer, method: "POST", body: { title: "x" } })).status, 403);
  const draft = [
    { id: "t1", type: "text", text: "Read this." },
    { id: "q1", type: "quiz", question: "Two plus two?", choices: ["3", "4"], correct: [1], why: "Arithmetic." },
  ];
  assert.equal((await call(`/api/portal/training/${slug}`, { method: "PATCH", body: { draft: [{ id: "x", type: "script" }] } })).status, 400);
  assert.equal((await call(`/api/portal/training/${slug}`, { method: "PATCH", body: { category: "nonsense" } })).status, 400);
  assert.equal((await call(`/api/portal/training/${slug}`, { method: "PATCH", body: { draft, departments: null, pass_score: 100, category: "essentials", due_days: 30 } })).status, 200);
  assert.equal((await call(`/api/portal/training/${slug}`, { as: peer, method: "PATCH", body: { title: "x" } })).status, 403);
  assert.equal((await call(`/api/portal/training/${slug}`, { as: peer })).status, 404, "drafts are hidden from the board");
  assert.ok(!(await call("/api/portal/training", { as: peer })).data.modules.some((m) => m.slug === slug));
  assert.equal((await call(`/api/portal/training/${slug}/publish`, { as: peer, method: "POST", body: {} })).status, 403);
  assert.equal((await call(`/api/portal/training/${slug}/publish`, { method: "POST", body: {} })).status, 200);

  const seen = (await call(`/api/portal/training/${slug}`, { as: peer })).data;
  assert.equal(seen.blocks.length, 2);
  assert.equal(seen.module.category, "essentials");
  assert.match(seen.module.my_due, /^\d{4}-\d{2}-\d{2}$/, "due 30 days after this person joined");
  const listed = (await call("/api/portal/training", { as: peer })).data.modules;
  for (const s of ["how-the-gsa-works", "board-expectations", "running-a-gsa-event", "gsa-money-basics"]) assert.ok(!listed.some((m) => m.slug === s), `${s} stays a draft`);
  assert.ok(!JSON.stringify(seen.blocks).includes("Arithmetic") && !("correct" in seen.blocks[1]), "no answers before checking");
  assert.equal((await call(`/api/portal/training/${slug}/complete`, { as: peer, method: "POST" })).status, 409, "a quiz must be passed");
  const quick = (await call(`/api/portal/training/${slug}/check`, { as: peer, method: "POST", body: { id: "q1", answer: [1] } })).data;
  assert.deepEqual([quick.right, quick.why], [true, "Arithmetic."], "one question can be checked straight away");
  assert.equal((await call(`/api/portal/training/${slug}/check`, { as: peer, method: "POST", body: { id: "nope", answer: [1] } })).status, 404);
  const place = { at: 1, answers: { q1: [0] }, checked: {}, firstTry: {}, ticked: [] };
  assert.equal((await call(`/api/portal/training/${slug}/progress`, { as: peer, method: "PUT", body: { state: place } })).status, 200);
  assert.equal((await call(`/api/portal/training/${slug}/progress`, { as: peer, method: "PUT", body: { state: { nope: 1 } } })).status, 400);
  assert.deepEqual((await call(`/api/portal/training/${slug}`, { as: peer })).data.progress, place, "progress comes back on any device");
  assert.equal((await call(`/api/portal/training/${slug}`, { as: officer })).data?.progress ?? null, null, "and only to its owner");
  const wrong = (await call(`/api/portal/training/${slug}/submit`, { as: peer, method: "POST", body: { answers: { q1: [0] } } })).data;
  assert.equal(wrong.passed, false);
  assert.equal(wrong.results[0].why, "Arithmetic.");
  const right = (await call(`/api/portal/training/${slug}/submit`, { as: peer, method: "POST", body: { answers: { q1: [1] } } })).data;
  assert.equal(right.passed, true);
  assert.equal((await call(`/api/portal/training/${slug}`, { as: peer })).data.progress, null, "finishing clears the saved place");
  const peerId = (await call("/api/portal/members")).data.members.find((m) => m.email === peer).id;
  const mine = (await call("/api/portal/training", { as: peer })).data;
  assert.ok(mine.completed.some((c) => c.module_id === mine.modules.find((m) => m.slug === slug).id));
  assert.equal((await call(`/api/portal/training/${slug}`, { as: peer })).data.attempts.length, 2);

  // The rules changed: publishing with redo makes everyone take it again.
  assert.equal((await call(`/api/portal/training/${slug}`, { method: "PATCH", body: { draft: [...draft, { id: "t2", type: "text", text: "New rule." }] } })).status, 200);
  assert.equal((await call(`/api/portal/training/${slug}/publish`, { method: "POST", body: { redo: true } })).status, 200);
  const after = (await call("/api/portal/training", { as: peer })).data;
  assert.ok(!after.completed.some((c) => c.module_id === after.modules.find((m) => m.slug === slug).id), "old completions stop counting");
  assert.equal((await call("/api/portal/members")).data.members.find((m) => m.id === peerId).trained, false);

  // Files live in R2; only lesson file types are accepted.
  const pdf = new TextEncoder().encode("%PDF-1.7 guide");
  const up = (body, name, as = ADMIN) => fetch(`${BASE}/api/portal/training/${slug}/files`, { method: "POST", body, headers: { "x-dev-email": as, "content-type": "application/octet-stream", "x-file-name": name } });
  const f = await up(pdf, "guide.pdf");
  assert.equal(f.status, 201, await f.clone().text());
  const fileId = (await f.json()).file.id;
  assert.equal((await up("<svg onload=alert(1)>", "x.png")).status, 415);
  assert.equal((await up(pdf, "guide.pdf", peer)).status, 403);
  const got = await fetch(`${BASE}/api/portal/training/files/${fileId}`, { headers: { "x-dev-email": peer } });
  assert.equal(got.status, 200);
  assert.match(got.headers.get("content-disposition"), /^attachment/);
  assert.equal(await got.text(), "%PDF-1.7 guide");

  const copy = await call(`/api/portal/training/${slug}/copy`, { method: "POST" });
  assert.equal(copy.status, 201);
  assert.equal(copy.data.module.slug, `${slug}-copy`);
  assert.equal((await call(`/api/portal/training/${slug}`, { method: "PATCH", body: { active: false } })).status, 200);
  assert.equal((await call(`/api/portal/training/${slug}`, { as: peer })).status, 404, "archived training is gone");
});

let officeId;
await step("office access: a member asks, an admin gives it, only admins manage it", async () => {
  const space = `Room ${run}`;
  const ask = await call("/api/portal/office", { as: officer, method: "POST", body: { space, reason: "Office hours" } });
  assert.equal(ask.status, 201, JSON.stringify(ask.data));
  officeId = ask.data.id;
  assert.equal((await call("/api/portal/office", { as: officer, method: "POST", body: { space } })).status, 409);
  assert.equal((await call("/api/portal/office", { as: officer, method: "POST", body: { space: "Other", member_id: 1 } })).status, 403);
  const mine = await call("/api/portal/office", { as: officer });
  assert.ok(mine.data.rows.every((r) => r.member_id === officerId), "a member sees only their own");
  assert.equal((await call(`/api/portal/office/${officeId}`, { as: officer, method: "PATCH", body: { status: "active" } })).status, 403);
  assert.equal((await call(`/api/portal/office/${officeId}`, { method: "PATCH", body: { status: "removed" } })).status, 409);
  const give = await call(`/api/portal/office/${officeId}`, { method: "PATCH", body: { status: "active", kind: "key", key_number: "K-12" } });
  assert.equal(give.status, 200, JSON.stringify(give.data));
  const row = (await call(`/api/portal/office?member_id=${officerId}`)).data.rows.find((r) => r.id === officeId);
  assert.equal(row.status, "active");
  assert.equal(row.kind, "key");
  assert.match(row.review_on, /^\d{4}-06-30$/);
  assert.equal((await call(`/api/portal/office/${officeId}`, { as: officer, method: "PATCH", body: { status: "withdrawn" } })).status, 409);
  const extra = await call("/api/portal/office", { as: officer, method: "POST", body: { space: `${space} B` } });
  assert.equal((await call(`/api/portal/office/${extra.data.id}`, { as: officer, method: "PATCH", body: { status: "withdrawn" } })).status, 200);
});

await step("checklists: steps tick themselves, people tick their own, admins edit steps", async () => {
  const mine = await call("/api/portal/checklists", { as: officer });
  assert.equal(mine.status, 200);
  assert.equal(mine.data.people.length, 1, "a member sees only their own checklist");
  assert.equal(mine.data.steps, null);
  const items = mine.data.people[0].items;
  assert.equal(mine.data.people[0].kind, "joining");
  const office = items.find((i) => i.auto === "office");
  assert.equal(office.state, "done", "office access given above ticks the office step");
  const manual = items.find((i) => !i.auto);
  assert.equal((await call("/api/portal/checklists/marks", { as: officer, method: "PUT", body: { member_id: officerId, step_id: manual.id, state: "done" } })).status, 200);
  const dragon = items.find((i) => i.auto === "system:DragonLink");
  assert.equal((await call("/api/portal/checklists/marks", { as: officer, method: "PUT", body: { member_id: officerId, step_id: dragon.id, state: "done" } })).status, 403);
  assert.equal((await call("/api/portal/checklists/marks", { as: officer, method: "PUT", body: { member_id: 1, step_id: manual.id, state: "done" } })).status, 403);
  assert.equal((await call(`/api/portal/checklists?member_id=1`, { as: officer })).status, 403);
  const leavingStep = (await call("/api/portal/checklists")).data.steps.find((x) => x.kind === "leaving");
  assert.equal((await call("/api/portal/checklists/marks", { method: "PUT", body: { member_id: officerId, step_id: leavingStep.id, state: "done" } })).status, 409);
  const added = await call("/api/portal/checklists/steps", { method: "POST", body: { kind: "joining", title: `Step ${run}`, auto: "system:Notion" } });
  assert.equal(added.status, 201, JSON.stringify(added.data));
  assert.equal((await call("/api/portal/checklists/steps", { method: "POST", body: { kind: "joining", title: "x", auto: "rm -rf" } })).status, 400);
  assert.equal((await call(`/api/portal/checklists/steps/${added.data.id}`, { method: "PATCH", body: { move: "up" } })).status, 200);
  assert.equal((await call(`/api/portal/checklists/steps/${added.data.id}`, { method: "PATCH", body: { archived: true } })).status, 200);
  assert.equal((await call(`/api/portal/checklists/steps/${added.data.id}`, { as: officer, method: "PATCH", body: { title: "x" } })).status, 403);
  const after = (await call(`/api/portal/checklists?member_id=${officerId}`)).data.people[0].items;
  assert.equal(after.find((i) => i.id === manual.id).how, "marked");
  assert.ok(!after.some((i) => i.id === added.data.id), "a removed step leaves the list");
});

await step("offboarding returns open access and blocks sign-in", async () => {
  const r = await call(`/api/portal/members/${officerId}/offboard`, { method: "POST" });
  assert.deepEqual(r.data.officeAccess.map((o) => o.key_number), ["K-12"], "office access held is listed to take back");
  const row = (await call(`/api/portal/office?member_id=${officerId}`)).data.rows.find((x) => x.id === officeId);
  assert.equal(row.status, "removing");
  const leaving = (await call(`/api/portal/checklists?member_id=${officerId}`)).data.people[0];
  assert.equal(leaving.kind, "leaving");
  assert.equal(leaving.items.find((i) => i.auto === "office").state, "open", "the key still has to come back");
  const fin = await call("/api/portal/checklists/finish", { method: "POST", body: { member_id: officerId } });
  assert.ok(fin.data.marked > 0);
  assert.ok((await call(`/api/portal/checklists?member_id=${officerId}`)).data.people[0].items.every((i) => i.state !== "open"));
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.openAccess.map((g) => g.system), ["DragonLink", "WhatsApp community"], "the WhatsApp group is on the list to take back");
  assert.equal((await call("/api/portal/me", { as: officer })).status, 403);
  assert.equal((await get(officerId, "photo", ADMIN)).status, 404);
  assert.equal((await get(officerId, "resume", ADMIN)).status, 404);
  assert.equal((await call(`/api/portal/members/${officerId}/profile`)).data.profile.hobbies, null);
});

await step("the last admin can't be demoted or offboarded", async () => {
  const admins = (await call("/api/portal/members")).data.members.filter((m) => m.role === "admin" && m.active);
  if (admins.length !== 1) return; // only meaningful with a single admin
  const r = await call(`/api/portal/members/${admins[0].id}`, { method: "PATCH", body: { role: "officer" } });
  assert.equal(r.status, 409);
});

await step("gsa@drexel.edu is a permanent admin: let in on first sign-in, never demoted or offboarded", async () => {
  const me = await call("/api/portal/me", { as: "gsa@drexel.edu" });
  assert.equal(me.status, 200, JSON.stringify(me.data));
  assert.equal(me.data.member.role, "admin");
  const id = me.data.member.id;
  for (const body of [{ role: "officer" }, { active: false }]) assert.equal((await call(`/api/portal/members/${id}`, { method: "PATCH", body })).status, 409, JSON.stringify(body));
  assert.equal((await call(`/api/portal/members/${id}/offboard`, { method: "POST" })).status, 409);
  assert.equal((await call(`/api/portal/members/${id}`, { method: "PATCH", body: { title: "GSA account" } })).status, 200, "other details can change");
  // Another admin can still be demoted by the GSA account (the permanent one is always there).
  const extra = (await call("/api/portal/members", { method: "POST", body: { email: `extra-admin-${run}@drexel.edu`, name: "Extra Admin", role: "admin" } })).data.member.id;
  assert.equal((await call(`/api/portal/members/${extra}`, { as: "gsa@drexel.edu", method: "PATCH", body: { role: "officer" } })).status, 200);
});

await step("invite to the team: admins mark who was sent the welcome email, first sign-in is noticed, the checklist ticks itself", async () => {
  const email = `invitee-${run}@drexel.edu`;
  const id = (await call("/api/portal/members", { method: "POST", body: { email, name: "Invitee Person", department: "Student Life" } })).data.member.id;
  const find = async () => (await call("/api/portal/members/invites")).data.people.find((p) => p.id === id);
  let p = await find();
  assert.equal(p.invited_at, null);
  assert.equal(p.first_seen_at, null);
  const welcomeStep = async () => (await call(`/api/portal/checklists?member_id=${id}`)).data.people[0].items.find((i) => i.auto === "invited");
  assert.equal((await welcomeStep()).state, "open");
  // Only admins see or mark invites.
  const nosy = `nosy-${run}@drexel.edu`;
  await call("/api/portal/members", { method: "POST", body: { email: nosy, name: "Nosy Officer" } });
  assert.equal((await call("/api/portal/members/invites", { as: nosy })).status, 403);
  assert.equal((await call("/api/portal/members/invites", { as: nosy, method: "POST", body: { ids: [id], invited: true } })).status, 403);
  for (const body of [{ ids: [], invited: true }, { ids: ["x"], invited: true }, { ids: [id] }]) assert.equal((await call("/api/portal/members/invites", { method: "POST", body })).status, 400, JSON.stringify(body));
  const marked = await call("/api/portal/members/invites", { method: "POST", body: { ids: [id, id], invited: true } });
  assert.equal(marked.status, 200, JSON.stringify(marked.data));
  assert.equal(marked.data.changed, 1);
  p = await find();
  assert.ok(p.invited_at);
  const item = await welcomeStep();
  assert.equal(item.state, "done");
  assert.equal(item.how, "auto");
  // Their first sign-in is recorded once and kept.
  assert.equal((await call("/api/portal/me", { as: email })).status, 200);
  const first = (await find()).first_seen_at;
  assert.ok(first);
  await call("/api/portal/me", { as: email });
  assert.equal((await find()).first_seen_at, first);
  // Undo takes the mark back.
  assert.equal((await call("/api/portal/members/invites", { method: "POST", body: { ids: [id], invited: false } })).status, 200);
  assert.equal((await find()).invited_at, null);
  assert.equal((await welcomeStep()).state, "open");
  const actions = (await call("/api/portal/audit")).data.entries.filter((e) => e.entity === "member" && e.entity_id === id).map((e) => e.action);
  assert.ok(actions.includes("invite") && actions.includes("uninvite"), actions.join());
});

await step("documents: anyone can list them; without Notion connected, adding one is refused, and only admins may try", async () => {
  const list = await call("/api/portal/library");
  assert.equal(list.status, 200);
  assert.equal(list.data.connected, false);
  assert.ok(Array.isArray(list.data.docs));
  const reader = `reader-${run}@drexel.edu`;
  await call("/api/portal/members", { method: "POST", body: { email: reader, name: "Reader Officer" } });
  assert.equal((await call("/api/portal/library", { as: reader })).status, 200);
  assert.equal((await call("/api/portal/library", { as: reader, method: "POST", body: { title: "X" } })).status, 403);
  assert.equal((await call("/api/portal/library", { method: "POST", body: { title: "X" } })).status, 409);
  assert.equal((await call("/api/portal/library/sync", { method: "POST" })).data.connected, false);
  assert.equal((await call("/api/portal/library/999999")).status, 404);
  assert.equal((await call("/api/portal/library/999999", { as: reader, method: "DELETE" })).status, 403);
});

// A board member still active at this point (the first officer has been offboarded by now).
const board = `reader-${run}@drexel.edu`;
await step("applications and votes: apply on the website, interview, the board votes in secret, a pass joins the team", async () => {
  const applicant = `applicant-${run}@drexel.edu`;
  const form = (fields, file) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    if (file) f.set("resume", file, "cv.pdf");
    return fetch(`${BASE}/api/apply`, { method: "POST", body: f, headers: { "cf-connecting-ip": `198.51.100.${run.length}` } });
  };
  const answers = { name: "Applicant Example", email: applicant, department: "Finance", role_interest: "leadership", hours: "3 to 5 hours a week", why: "To help graduate students find each other.", skills: "Budgets for a student club.", issue: "Funding for conferences." };
  assert.equal((await form({ ...answers, email: "someone@gmail.com" })).status, 400);
  assert.equal((await form({ ...answers, website: "spam" })).status, 202);
  assert.equal((await form(answers, new Blob(["not a pdf at all"]))).status, 415);
  const sent = await form(answers);
  assert.equal(sent.status, 201, await sent.text());
  assert.equal((await form({ ...answers, program: "MS Finance" })).status, 200, "applying again while new updates it");

  const officerList = await call("/api/portal/applications", { as: board });
  assert.equal(officerList.status, 403);
  const apps = (await call("/api/portal/applications")).data.applications.filter((a) => a.email === applicant);
  assert.equal(apps.length, 1);
  const app = apps[0];
  assert.equal(app.program, "MS Finance");
  assert.equal(app.status, "new");
  const scored = await call(`/api/portal/applications/${app.id}`, { method: "PATCH", body: { status: "interviewed", scores: { reliability: 3, communication: 2, time: 2, fit: 3, motivation: 2, process: 2, bogus: 9 }, notes: "Clear and prepared." } });
  assert.equal(scored.status, 200, JSON.stringify(scored.data));
  assert.deepEqual(JSON.parse(scored.data.application.scores), { reliability: 3, communication: 2, time: 2, fit: 3, motivation: 2, process: 2 });
  assert.equal((await call(`/api/portal/applications/${app.id}`, { method: "PATCH", body: { status: "accepted" } })).status, 400, "only a vote accepts someone");

  assert.equal((await call("/api/portal/motions", { as: board, method: "POST", body: { kind: "other", title: "Officers can't open motions" } })).status, 403);
  const opened = await call("/api/portal/motions", { method: "POST", body: { kind: "appointment", application_id: app.id, appoint_title: "Finance Chair", refs: "gsa-bylaws-and-constitution/4.4" } });
  assert.equal(opened.status, 201, JSON.stringify(opened.data));
  const motion = opened.data.motion;
  assert.equal(motion.secret, true);
  assert.equal(motion.rule, "board_majority");
  assert.match(motion.title, /Appoint Applicant Example as Finance Chair, Finance/);
  assert.equal((await form(answers)).status, 409, "a nominated application can't be changed from the website");

  // Everyone active on the board votes yes; the motion closes by itself once the last ballot is in.
  const voters = (await call("/api/portal/members")).data.members.filter((m) => m.active && m.email.toLowerCase() !== "gsa@drexel.edu").map((m) => m.email);
  assert.equal(motion.eligible, voters.length);
  const first = await call(`/api/portal/motions/${motion.id}/vote`, { method: "POST", body: { choice: "yes" } });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal((await call(`/api/portal/motions/${motion.id}/vote`, { method: "POST", body: { choice: "no" } })).status, 409, "secret ballots can't be changed");
  const mid = (await call(`/api/portal/motions/${motion.id}`)).data.motion;
  assert.equal(mid.tally, null, "no count while it's open");
  assert.ok(mid.ballots.every((b) => b.choice === null), "nobody sees how anyone voted");
  for (const v of voters.filter((e) => e !== ADMIN)) {
    const r = await call(`/api/portal/motions/${motion.id}/vote`, { as: v, method: "POST", body: { choice: "yes" } });
    assert.ok([200, 409].includes(r.status), `${r.status} ${JSON.stringify(r.data)}`);
  }
  const done = (await call(`/api/portal/motions/${motion.id}`)).data.motion;
  assert.equal(done.status, "closed");
  assert.equal(done.result, "passed");
  assert.equal(done.tally.yes, voters.length);
  assert.ok(done.ballots.every((b) => b.choice === null), "still secret after closing");
  assert.match(done.minutes, /^Motion: Appoint Applicant Example .*\(§4\.4\)\. Passed, .*secret ballot\.$/);
  const joined = (await call("/api/portal/members")).data.members.find((m) => m.email === applicant);
  assert.ok(joined?.active, "the appointee is on the team");
  assert.equal(joined.title, "Finance Chair");
  const after = (await call("/api/portal/applications")).data.applications.find((a) => a.id === app.id);
  assert.equal(after.status, "accepted");
  assert.equal(after.member_id, joined.id);
});

await step("votes: recorded votes can change until closing and are shown after; a removal's subject can't vote", async () => {
  const boardId = (await call("/api/portal/members")).data.members.find((m) => m.email === board).id;
  const opened = await call("/api/portal/motions", { method: "POST", body: { kind: "budget", title: `Spend $200 on banners ${run}` } });
  assert.equal(opened.status, 201, JSON.stringify(opened.data));
  const id = opened.data.motion.id;
  assert.equal(opened.data.motion.secret, false);
  assert.equal((await call(`/api/portal/motions/${id}/vote`, { as: board, method: "POST", body: { choice: "no" } })).status, 200);
  assert.equal((await call(`/api/portal/motions/${id}/vote`, { as: board, method: "POST", body: { choice: "abstain" } })).status, 200);
  assert.equal((await call(`/api/portal/motions/${id}/vote`, { as: board, method: "POST", body: { choice: "maybe" } })).status, 400);
  const mine = (await call(`/api/portal/motions/${id}`, { as: board })).data.motion;
  assert.equal(mine.my.choice, "abstain");
  assert.ok(mine.ballots.every((b) => b.choice === null), "recorded choices are hidden until it closes");
  await call(`/api/portal/motions/${id}/vote`, { method: "POST", body: { choice: "yes" } });
  assert.equal((await call(`/api/portal/motions/${id}`, { as: board, method: "POST", body: { action: "close" } })).status, 403);
  const closed = await call(`/api/portal/motions/${id}`, { method: "POST", body: { action: "close" } });
  assert.equal(closed.data.motion.status, "closed");
  assert.equal(closed.data.motion.ballots.find((b) => b.name === "Reader Officer").choice, "abstain");
  assert.ok(closed.data.motion.ballots.some((b) => b.choice === "yes"));
  assert.equal((await call(`/api/portal/motions/${id}/vote`, { as: board, method: "POST", body: { choice: "yes" } })).status, 409);

  const removal = await call("/api/portal/motions", { method: "POST", body: { kind: "removal", title: "Petition to remove", subject_member_id: boardId } });
  assert.equal(removal.status, 201, JSON.stringify(removal.data));
  assert.equal(removal.data.motion.secret, true);
  assert.equal((await call(`/api/portal/motions/${removal.data.motion.id}/vote`, { as: board, method: "POST", body: { choice: "no" } })).status, 403);
  const withdrawn = await call(`/api/portal/motions/${removal.data.motion.id}`, { method: "POST", body: { action: "withdraw" } });
  assert.equal(withdrawn.data.motion.status, "withdrawn");
  assert.equal((await call("/api/portal/motions", { method: "POST", body: { kind: "other", title: "Too soon", closes_at: new Date().toISOString() } })).status, 400);
});

await step("finance: tools by department and person, a department asks, Finance approves and pays, others can't see it", async () => {
  const spender = `spender-${run}@drexel.edu`;
  const other = `viewer-${run}@drexel.edu`;
  const dept = `Dept ${run}`;
  const otherDept = `Other ${run}`;
  for (const [email, name, department] of [[spender, "Spender Officer", dept], [other, "Viewer Officer", otherDept]]) assert.equal((await call("/api/portal/members", { method: "POST", body: { email, name, department } })).status, 201);
  const otherId = (await call("/api/portal/members")).data.members.find((m) => m.email === other).id;
  assert.equal((await call("/api/portal/me", { as: spender })).data.member.tools.finance, "record", "a department with no setting can ask to spend");
  assert.equal((await call("/api/portal/tools", { as: spender })).status, 403);
  assert.equal((await call("/api/portal/tools", { method: "PUT", body: { tool: "finance", department: otherDept, level: "see" } })).status, 200);
  assert.equal((await call("/api/portal/tools", { method: "PUT", body: { tool: "finance", department: otherDept, level: "boss" } })).status, 400);
  assert.equal((await call("/api/portal/me", { as: other })).data.member.tools.finance, "see");
  const tools = (await call("/api/portal/tools")).data.tools[0];
  assert.equal(tools.departments.find((d) => d.department === otherDept).level, "see");

  const years = (await call("/api/portal/finance")).data.years.map((y) => y.label);
  const label = Array.from({ length: 20 }, (_, i) => `FY${99 - i}`).find((l) => !years.includes(l));
  assert.equal((await call("/api/portal/finance/years", { as: spender, method: "POST", body: { label } })).status, 403);
  const year = await call("/api/portal/finance/years", { method: "POST", body: { label } });
  assert.equal(year.status, 201, JSON.stringify(year.data));
  const yearId = year.data.year.id;
  const mk = async (name, department, allocated) => {
    const r = await call("/api/portal/finance/budgets", { method: "POST", body: { year_id: yearId, name, department, kind: "department", allocated } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.data.budget.id;
  };
  const mine = await mk(`Budget ${run}`, dept, "1,000");
  const theirs = await mk(`Other budget ${run}`, otherDept, 500);

  const seen = (await call(`/api/portal/finance?year=${yearId}`, { as: spender })).data;
  assert.equal(seen.level, "record");
  assert.deepEqual(seen.budgets.map((b) => b.id), [mine], "only their own department's budget");
  assert.equal(seen.orgs.length, 0, "sponsored organizations are Finance's");
  assert.equal((await call("/api/portal/finance/lines", { as: spender, method: "POST", body: { budget_id: mine, name: "Winter social", expected: 400, approved: 999 } })).status, 403, "only Finance sets the approved amount");
  const looked = (await call(`/api/portal/finance?year=${yearId}&as=${encodeURIComponent(dept)}`)).data;
  assert.deepEqual(looked.preview, { department: dept, level: "record" }, "admins can see Finance as a department does");
  assert.deepEqual(looked.budgets.map((b) => b.id), [mine]);
  assert.equal(looked.orgs.length, 0);
  const sneaky = (await call(`/api/portal/finance?year=${yearId}&as=${encodeURIComponent(otherDept)}`, { as: spender })).data;
  assert.equal(sneaky.preview, undefined, "only Finance and admins can look as another department");
  assert.deepEqual(sneaky.budgets.map((b) => b.id), [mine]);
  const line = await call("/api/portal/finance/lines", { as: spender, method: "POST", body: { budget_id: mine, name: "Winter social", expected: 400 } });
  assert.equal(line.status, 201, JSON.stringify(line.data));
  const asked = await call("/api/portal/finance/spend", { as: spender, method: "POST", body: { budget_id: mine, line_id: line.data.line.id, item: "Pizza", amount: "250.00" } });
  assert.equal(asked.status, 201, JSON.stringify(asked.data));
  assert.equal(asked.data.spend.status, "requested");
  const sid = asked.data.spend.id;
  assert.equal((await call("/api/portal/finance/spend", { as: spender, method: "POST", body: { budget_id: mine, item: "x", amount: 5, status: "paid" } })).status, 403);
  assert.equal((await call("/api/portal/finance/spend", { as: spender, method: "POST", body: { budget_id: theirs, item: "x", amount: 5 } })).status, 403, "another department's budget");
  assert.equal((await call("/api/portal/finance/spend", { as: other, method: "POST", body: { budget_id: theirs, item: "x", amount: 5 } })).status, 403, "see can't ask");
  assert.equal((await call("/api/portal/finance/spend", { as: spender, method: "POST", body: { budget_id: mine, item: "x", amount: "lots" } })).status, 400);
  assert.equal((await call(`/api/portal/finance/spend/${sid}`, { as: spender, method: "PATCH", body: { amount: 300 } })).status, 200);
  assert.equal((await call(`/api/portal/finance/spend/${sid}`, { as: spender, method: "PATCH", body: { status: "paid" } })).status, 403);
  assert.equal((await call(`/api/portal/finance/spend/${sid}`, { as: other, method: "PATCH", body: { amount: 1 } })).status, 403);

  const receipt = (body, as = spender) => fetch(`${BASE}/api/portal/finance/spend/${sid}/receipt`, { method: "PUT", body, headers: { "x-dev-email": as, "content-type": "application/octet-stream", "x-file-name": "quote.pdf" } });
  assert.equal((await receipt(new TextEncoder().encode("not a receipt"))).status, 415);
  assert.equal((await receipt(new TextEncoder().encode("%PDF-1.4\n" + "x".repeat(300)))).status, 200);
  assert.equal((await fetch(`${BASE}/api/portal/finance/spend/${sid}/receipt`, { headers: { "x-dev-email": other } })).status, 403);
  const got = await fetch(`${BASE}/api/portal/finance/spend/${sid}/receipt`, { headers: { "x-dev-email": spender } });
  assert.equal(got.status, 200);
  assert.equal(got.headers.get("content-type"), "application/pdf");

  assert.equal((await call(`/api/portal/finance/spend/${sid}`, { method: "PATCH", body: { status: "approved" } })).data.spend.decided_by, ADMIN);
  assert.equal((await call(`/api/portal/finance/spend/${sid}`, { as: spender, method: "PATCH", body: { amount: 1 } })).status, 409, "decided: the asker can't change it");
  const paid = await call(`/api/portal/finance/spend/${sid}`, { method: "PATCH", body: { status: "paid", pr_number: "PR-1", pr_date: "2026-12-01" } });
  assert.equal(paid.data.spend.status, "paid");
  assert.ok(paid.data.spend.paid_on);
  assert.equal((await call(`/api/portal/finance/spend/${sid}`, { as: spender, method: "DELETE" })).status, 403);
  assert.equal((await call(`/api/portal/finance/budgets/${mine}`, { method: "DELETE" })).status, 409, "a budget with spending stays");

  assert.equal((await call("/api/portal/finance/orgs", { as: spender, method: "POST", body: { year_id: yearId, name: `Org ${run}` } })).status, 403);
  const org = await call("/api/portal/finance/orgs", { method: "POST", body: { year_id: yearId, name: `Org ${run}`, tier: 2, requested: 3000, cut_pct: 2 } });
  assert.equal(org.status, 201, JSON.stringify(org.data));
  assert.equal((await call(`/api/portal/finance/orgs/${org.data.org_id}`, { method: "PATCH", body: { year_id: yearId, spent: 120, cut_pct: 140 } })).status, 400);
  assert.equal((await call("/api/portal/finance/raised", { method: "POST", body: { year_id: yearId, source: "Guest tickets", amount: 80 } })).status, 201);

  assert.equal((await call("/api/portal/tools", { method: "PUT", body: { tool: "finance", member_id: otherId, level: "manage" } })).status, 200);
  const delegate = (await call(`/api/portal/finance?year=${yearId}`, { as: other })).data;
  assert.equal(delegate.level, "manage", "a person's own level beats their department's");
  assert.equal(delegate.budgets.length, 2);
  assert.equal(delegate.orgs[0].requested_cents, 300000);
  assert.equal(delegate.raised[0].amount_cents, 8000);
  assert.equal(delegate.spend.find((s) => s.id === sid).amount_cents, 30000);
  assert.equal((await call("/api/portal/tools", { method: "PUT", body: { tool: "finance", member_id: otherId, level: null } })).status, 200);
  assert.equal((await call("/api/portal/me", { as: other })).data.member.tools.finance, "see");
  assert.equal((await call("/api/portal/tools", { method: "PUT", body: { tool: "finance", department: otherDept, level: "none" } })).status, 200);
  assert.equal((await call(`/api/portal/finance?year=${yearId}`, { as: other })).status, 403);
  assert.equal((await call(`/api/portal/finance/event/1`, { as: other })).data.spend.length, 0);
});

await step("funding reviews: the rota assigns reviewers, reviewers score, an award lands in Finance, no names", async () => {
  const aa = `aa-${run}@drexel.edu`;
  const rev = `rev-${run}@drexel.edu`;
  for (const [email, name, department] of [[aa, "Academic Officer", "Academic Affairs"], [rev, "Review Officer", `Dept ${run}`]]) assert.equal((await call("/api/portal/members", { method: "POST", body: { email, name, department } })).status, 201);
  const ids = Object.fromEntries((await call("/api/portal/members")).data.members.map((m) => [m.email, m.id]));
  const seen = await call("/api/portal/awards?year=FY27", { as: rev });
  assert.equal(seen.status, 200, "everyone can see the totals");
  assert.equal(seen.data.level, "see");
  assert.equal(seen.data.programs.find((p) => p.key === "travel").cap_cents, 80000);
  assert.equal(seen.data.programs.find((p) => p.key === "health").allocation_cents, 750000);
  assert.equal((await call("/api/portal/awards", { as: rev, method: "POST", body: { program: "travel" } })).status, 403);
  assert.equal((await call("/api/portal/awards/rota", { as: rev, method: "PUT", body: { program: "travel", member_ids: [ids[rev]] } })).status, 403);
  assert.equal((await call("/api/portal/awards/rota", { as: aa, method: "PUT", body: { program: "travel", member_ids: [ids[rev], ids[aa]] } })).status, 200);

  const log = (n, more = {}) => call("/api/portal/awards", { as: aa, method: "POST", body: { program: "travel", infoready: `${run}-${n}`, received_on: "2026-12-01", college: "College of Engineering", level: "Doctoral", conference: "A national meeting", ...more } });
  const first = await log(1);
  assert.equal(first.status, 201, JSON.stringify(first.data));
  assert.equal(first.data.award.reviewer_id, ids[rev], "first on the rota");
  assert.equal(first.data.award.year_label, "FY27");
  assert.equal(first.data.award.review_due, "2026-12-08", "a week to review by default");
  assert.equal((await log(2)).data.award.reviewer_id, ids[aa], "fewest open reviews");
  assert.equal((await log(3)).data.award.reviewer_id, ids[rev], "a tie goes to whoever was given one longest ago");
  assert.equal((await log(1)).status, 409, "the same InfoReady number twice");
  assert.equal((await log(4, { notes: "email student@drexel.edu" })).status, 400, "no emails or names");
  const id = first.data.award.id;
  assert.equal((await call("/api/portal/awards?mine=1", { as: rev })).data.awards.length, 2);

  const review = (body, as = rev) => call(`/api/portal/awards/${id}`, { as, method: "PATCH", body });
  assert.equal((await review({ scores: { need: 11 } })).status, 400);
  assert.equal((await review({ recommendation: "approve", recommended: 900 })).status, 400, "over the $800 cap");
  const reviewed = await review({ scores: { materials: 5, expenses: 4, meeting: 4, outcome: 5, need: 8 }, recommendation: "approve", recommended: 800, review_note: "Strong abstract" });
  assert.equal(reviewed.status, 200, JSON.stringify(reviewed.data));
  assert.equal(reviewed.data.award.status, "reviewed");
  assert.equal((await review({ status: "awarded", amount: 800 })).status, 403, "the reviewer doesn't record the outcome");
  assert.equal((await call(`/api/portal/awards/${id}`, { as: outsider, method: "PATCH", body: { recommendation: "deny" } })).status !== 200, true);

  const fy27 = (await call("/api/portal/finance")).data.years.find((y) => y.label === "FY27") ?? (await call("/api/portal/finance/years", { method: "POST", body: { label: "FY27" } })).data.year;
  const fund = await call("/api/portal/finance/budgets", { method: "POST", body: { year_id: fy27.id, name: `Travel Subsidy ${run}`, department: "Academic Affairs", kind: "fund", allocated: 15000 } });
  assert.equal(fund.status, 201, JSON.stringify(fund.data));
  assert.equal((await call("/api/portal/awards/settings", { as: aa, method: "PUT", body: { program: "travel", year: "FY27", allocation: 15000, cap: 800, budget_id: fund.data.budget.id } })).status, 200);
  assert.equal((await review({ status: "awarded", amount: 900 }, aa)).status, 400, "over the cap");
  const won = await review({ status: "awarded", amount: 800 }, aa);
  assert.equal(won.status, 200, JSON.stringify(won.data));
  assert.ok(won.data.award.spend_id, "an award is spending on the program's Finance budget");
  const inFinance = (await call(`/api/portal/finance?year=${fy27.id}`)).data.spend.find((s) => s.id === won.data.award.spend_id);
  assert.equal(inFinance.status, "approved");
  assert.equal(inFinance.amount_cents, 80000);
  assert.match(inFinance.item, new RegExp(`InfoReady ${run}-1`));
  const t = (await call("/api/portal/awards?year=FY27", { as: aa })).data;
  assert.equal(t.awards.find((a) => a.id === id).status, "awarded");
  assert.equal((await review({ status: "denied" }, aa)).data.award.spend_id, null, "a change of mind takes it back off the budget");
  assert.equal((await call(`/api/portal/finance?year=${fy27.id}`)).data.spend.some((s) => s.id === won.data.award.spend_id), false);
  assert.equal((await call(`/api/portal/awards/${id}`, { as: rev, method: "DELETE" })).status, 403);
  assert.equal((await call(`/api/portal/awards/${id}`, { as: aa, method: "DELETE" })).status, 200);
});

await step("audit log records the changes", async () => {
  // The log comes 100 entries at a time, newest first: read every page.
  const entries = [];
  for (let before = 0, page; (page = (await call(`/api/portal/audit${before ? `?before=${before}` : ""}`)).data.entries).length; before = page.at(-1).id) entries.push(...page);
  const actions = new Set(entries.map((e) => `${e.entity}:${e.action}`));
  for (const a of ["member:create", "access_grant:revoke", "request:redact", "report:submit", "member:offboard", "office_access:request", "office_access:active", "checklist:done", "checklist_step:create", "checklist:finish", "training_module:publish", "training:pass", "department:calendar_level", "member:calendar_level", "application:submit", "motion:open", "motion:close", "fin_spend:request", "fin_spend:approved", "fin_spend:paid", "department:tool_level", "member:tool_level", "award:log", "award:awarded", "award:denied"]) assert.ok(actions.has(a), a);
});

await step("signed-out requests get 401 when dev sign-in is off", async () => {
  // Only checks the shape: with DEV_AUTH_EMAIL set locally, a request with no header still signs in as the dev user.
  const res = await fetch(`${BASE}/api/portal/me`);
  assert.ok([200, 401].includes(res.status));
});

const failed = steps.filter(([s]) => s === "fail").length;
console.log(`\n${steps.length - failed}/${steps.length} passed`);
process.exit(failed ? 1 : 0);
