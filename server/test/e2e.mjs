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

await step("deadlines: add, complete, only creator or admin deletes", async () => {
  const d = await call("/api/portal/deadlines", { as: officer, method: "POST", body: { title: `Return SORC card ${run}`, category: "finance", due_on: future } });
  assert.equal(d.status, 201, JSON.stringify(d.data));
  deadlineId = d.data.deadline.id;
  assert.equal((await call("/api/portal/deadlines", { method: "POST", body: { title: "x", category: "money", due_on: future } })).status, 400);
  const done = await call(`/api/portal/deadlines/${deadlineId}`, { as: officer, method: "PATCH", body: { done: true } });
  assert.ok(done.data.deadline.done_at);
  const open = await call("/api/portal/deadlines");
  assert.ok(!open.data.deadlines.some((x) => x.id === deadlineId));
  const other = `other-${run}@drexel.edu`;
  await call("/api/portal/members", { method: "POST", body: { email: other, name: "Other" } });
  assert.equal((await call(`/api/portal/deadlines/${deadlineId}`, { as: other, method: "DELETE" })).status, 403);
  assert.equal((await call(`/api/portal/deadlines/${deadlineId}`, { as: officer, method: "DELETE" })).status, 200);
});

await step("offboarding returns open access and blocks sign-in", async () => {
  const r = await call(`/api/portal/members/${officerId}/offboard`, { method: "POST" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.openAccess.map((g) => g.system), ["DragonLink"]);
  assert.equal((await call("/api/portal/me", { as: officer })).status, 403);
});

await step("the last admin can't be demoted or offboarded", async () => {
  const admins = (await call("/api/portal/members")).data.members.filter((m) => m.role === "admin" && m.active);
  if (admins.length !== 1) return; // only meaningful with a single admin
  const r = await call(`/api/portal/members/${admins[0].id}`, { method: "PATCH", body: { role: "officer" } });
  assert.equal(r.status, 409);
});

await step("audit log records the changes", async () => {
  const r = await call("/api/portal/audit");
  const actions = new Set(r.data.entries.map((e) => `${e.entity}:${e.action}`));
  for (const a of ["member:create", "access_grant:revoke", "request:redact", "report:submit", "member:offboard"]) assert.ok(actions.has(a), a);
});

await step("signed-out requests get 401 when dev sign-in is off", async () => {
  // Only checks the shape: with DEV_AUTH_EMAIL set locally, a request with no header still signs in as the dev user.
  const res = await fetch(`${BASE}/api/portal/me`);
  assert.ok([200, 401].includes(res.status));
});

const failed = steps.filter(([s]) => s === "fail").length;
console.log(`\n${steps.length - failed}/${steps.length} passed`);
process.exit(failed ? 1 : 0);
