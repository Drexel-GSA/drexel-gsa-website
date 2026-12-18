import assert from "node:assert/strict";
import { test } from "node:test";
import { CHECKLISTS } from "../checklists.ts";
import { checkAnswer, publicQuest, QUESTS, questBySlug } from "../quests.ts";

test("every quest is well formed and never sends answers to the browser", () => {
  const slugs = new Set<string>();
  for (const q of QUESTS) {
    assert.ok(!slugs.has(q.slug), q.slug);
    slugs.add(q.slug);
    assert.ok(q.levels.length >= 2);
    for (const l of q.levels) {
      assert.ok(l.answer >= 0 && l.answer < l.options.length, `${q.slug}: ${l.title}`);
      assert.ok(l.lesson.length && l.question && l.why);
    }
    const out = JSON.stringify(publicQuest(q));
    assert.equal(out.includes('"answer"'), false);
    assert.equal(out.includes('"why"'), false);
  }
});

test("levels go in order, wrong answers give nothing away, the last one finishes", () => {
  const q = questBySlug("travel-award-review")!;
  assert.equal(checkAnswer(q, 0, 2, 0).ok, false);
  const wrong = checkAnswer(q, 0, 0, 0);
  assert.deepEqual(wrong.ok && [wrong.correct, wrong.why], [false, null]);
  const right = checkAnswer(q, 0, 0, q.levels[0].answer);
  assert.ok(right.ok && right.correct && !right.finished);
  const last = q.levels.length - 1;
  const fin = checkAnswer(q, last, last, q.levels[last].answer);
  assert.ok(fin.ok && fin.finished);
  assert.equal(checkAnswer(q, 0, 0, 99).ok, false);
});

test("travel award facts match the published rules", () => {
  const text = JSON.stringify(questBySlug("travel-award-review"));
  for (const fact of ["$800", "3.00", "three weeks", "3 weeks", "gradawards@drexel.edu", "oral"]) {
    assert.ok(text.includes(fact) || (fact === "three weeks" && text.includes("3 weeks")), fact);
  }
});

test("checklist steps have unique keys", () => {
  for (const steps of Object.values(CHECKLISTS)) assert.equal(new Set(steps.map((s) => s.key)).size, steps.length);
});
