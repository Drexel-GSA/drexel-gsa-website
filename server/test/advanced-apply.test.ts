import assert from "node:assert/strict";
import { test } from "node:test";
import { purgeApplications } from "../advanced/applications.ts";
import { interviewInvite, parseApplication, readScores, rubricTotal, strongBasis } from "../../web/components/portal-advanced/apply-rules.ts";

const good = {
  name: "Sam Example",
  email: "SE123@Drexel.edu",
  department: "Student Life",
  second_choice: "Student Life",
  role_interest: "leadership",
  hours: "3 to 5 hours a week",
  why: "I want graduate students to have more to do together.",
  skills: "I ran events for my department for two years.",
  schedule: "",
  issue: "Housing costs and finding community.",
  eligible_confirmed: "true",
};

test("an application needs a Drexel email and answers to the main questions", () => {
  const a = parseApplication(good);
  assert.equal(a.email, "se123@drexel.edu");
  assert.equal(a.second_choice, null, "a second choice equal to the first is dropped");
  assert.equal(a.eligible_confirmed, true);
  assert.equal(a.answers.hours, "3 to 5 hours a week");
  assert.throws(() => parseApplication({ ...good, email: "sam@gmail.com" }), /Drexel email/);
  assert.throws(() => parseApplication({ ...good, department: "Parking" }), /department/);
  assert.throws(() => parseApplication({ ...good, why: "fun" }), /Why do you want/);
  assert.throws(() => parseApplication({ ...good, hours: "lots" }), /hours/);
  assert.equal(parseApplication({ ...good, eligible_confirmed: undefined }).eligible_confirmed, false);
});

test("the rubric: 12 of 18 with no 1 in reliability or time commitment is a strong basis", () => {
  const all2 = { reliability: 2, communication: 2, time: 2, fit: 2, motivation: 2, process: 2 };
  assert.equal(rubricTotal(readScores(all2)), 12);
  assert.equal(strongBasis(readScores(all2)), true);
  assert.equal(strongBasis(readScores({ ...all2, reliability: 1, fit: 3 })), false);
  assert.equal(strongBasis(readScores({ ...all2, communication: 1, fit: 3 })), true);
  assert.equal(strongBasis(readScores({ ...all2, fit: 1 })), false);
  assert.equal(strongBasis(readScores({ reliability: 3 })), null, "unfinished");
  assert.deepEqual(readScores({ reliability: 5, time: "3", fit: 3 }), { fit: 3 });
});

test("the interview invitation uses the first name and leaves gaps to fill", () => {
  const e = interviewInvite({ name: "Sam Example", department: "Finance" }, { when: "", where: "Room 101", from: "" });
  assert.match(e.body, /^Hi Sam,/);
  assert.match(e.body, /\(Finance\)/);
  assert.match(e.body, /When: \[suggest/);
  assert.match(e.body, /Where: Room 101/);
});

test("details are deleted 30 days after a decision, resumes included", async () => {
  const deleted: string[] = [];
  const runs: { sql: string; args: unknown[] }[] = [];
  let selectArgs: unknown[] = [];
  const db = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          if (sql.startsWith("SELECT")) selectArgs = args;
          return {
            all: async () => ({ results: [{ id: 4, resume_key: "applications/a.pdf" }, { id: 5, resume_key: null }] }),
            sql,
            args,
          };
        },
      };
    },
    batch: async (s: { sql: string; args: unknown[] }[]) => {
      runs.push(...s);
      return [];
    },
  };
  const bucket = { delete: async (k: string | string[]) => void deleted.push(...[k].flat()), get: async () => null, put: async () => null };
  const n = await purgeApplications(db as never, bucket, new Date("2026-03-31T12:00:00Z"));
  assert.equal(n, 2);
  assert.equal(selectArgs[0], "2026-03-01T12:00:00.000Z");
  assert.deepEqual(deleted, ["applications/a.pdf"]);
  assert.equal(runs.length, 2);
  assert.match(runs[0].sql, /answers = NULL.*notes = NULL.*scores = NULL.*resume_key = NULL/);
});
