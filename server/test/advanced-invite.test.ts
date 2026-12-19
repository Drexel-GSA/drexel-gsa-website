import assert from "node:assert/strict";
import { test } from "node:test";
import { checklist, type Facts, type Step } from "../../web/components/portal-advanced/checklist-rules.ts";
import { addressList, groupOf, inGroup, mailto, welcome, type Invitee } from "../../web/components/portal-advanced/invite-rules.ts";

const person = (id: number, email: string, invited_at: string | null = null, first_seen_at: string | null = null): Invitee => ({ id, name: `Person ${id}`, email, department: null, title: null, invited_at, first_seen_at });
const people = [
  person(1, "gsa@drexel.edu"),
  person(2, "new.one@drexel.edu"),
  person(3, "Waiting@Drexel.edu", "2026-12-18T10:00:00Z"),
  person(4, "in@drexel.edu", "2026-12-18T10:00:00Z", "2026-12-18T12:00:00Z"),
  person(5, "early@drexel.edu", null, "2026-12-18T09:00:00Z"),
];

test("people fall into not invited, invited but not signed in, and signed in; the GSA account is never on the list", () => {
  assert.deepEqual(people.map(groupOf), ["new", "new", "waiting", "in", "in"]);
  assert.deepEqual(inGroup(people, "new").map((p) => p.id), [2]);
  assert.deepEqual(inGroup(people, "waiting").map((p) => p.id), [3]);
  assert.deepEqual(inGroup(people, "in").map((p) => p.id), [4, 5]);
  assert.deepEqual(inGroup(people, "all").map((p) => p.id), [2, 3, 4, 5]);
});

test("the address list is lower case, without repeats, separated for Outlook", () => {
  assert.equal(addressList([people[2], people[1], { email: " new.one@drexel.edu " }]), "waiting@drexel.edu; new.one@drexel.edu");
  assert.equal(addressList([]), "");
});

test("the welcome email carries the link and signs off as the sender, or as the board from the GSA account", () => {
  const body = welcome({ link: "https://portal.example/portal/", sender: { name: "Sam Rivera", title: "President" } });
  assert.match(body, /Open it here: https:\/\/portal\.example\/portal\//);
  assert.match(body, /Drexel email address/);
  assert.match(body, /optional/);
  assert.match(body, /Welcome aboard,\nSam Rivera\nPresident\n/);
  assert.match(welcome({ link: "x", sender: { name: "GSA", title: null } }), /Welcome aboard,\nThe GSA Executive Board\n/);
  assert.doesNotMatch(body, /birthday/i);
});

test("the email link puts everyone in Bcc, not To", () => {
  const link = mailto([people[1], people[2]], "Hi & welcome", "Line 1\nLine 2");
  assert.ok(link.startsWith("mailto:?bcc="));
  assert.equal(decodeURIComponent(link.slice(12, link.indexOf("&"))), "new.one@drexel.edu,waiting@drexel.edu");
  assert.match(link, /subject=Hi%20%26%20welcome/);
  assert.match(link, /body=Line%201%0ALine%202/);
});

test("the welcome email step ticks itself once someone is marked as invited", () => {
  const steps: Step[] = [{ id: 1, kind: "joining", title: "Send the welcome email", detail: null, owner: null, departments: null, auto: "invited", sort: 5 }];
  const facts: Facts = { profileDone: false, trainingDone: false, office: { active: false, toTakeBack: false }, systems: [] };
  assert.equal(checklist("joining", steps, null, facts, [])[0].state, "open");
  const [item] = checklist("joining", steps, null, { ...facts, invited: true }, []);
  assert.equal(item.state, "done");
  assert.equal(item.how, "auto");
});
