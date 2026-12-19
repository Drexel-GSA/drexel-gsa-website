import assert from "node:assert/strict";
import { test } from "node:test";
import { checkScores, dueState, nextReviewer, programTotals, RUBRIC_MAX, scoreTotal, type Award } from "../../web/components/portal-advanced/award-rules.ts";

const a = (id: number, over: Partial<Award>): Award => ({ id, program: "travel", year_label: "FY27", status: "review", reviewer_id: null, review_due: null, recommended_cents: null, amount_cents: null, ...over });

test("the rubric is out of 30 and each score stays within its range", () => {
  assert.equal(RUBRIC_MAX, 30);
  assert.deepEqual(checkScores({ materials: 5, need: 10 }), { materials: 5, need: 10 });
  assert.equal(scoreTotal({ materials: 5, need: 10 }), 15);
  assert.equal(scoreTotal({}), null);
  assert.match(String(checkScores({ need: 11 })), /1 to 10/);
  assert.match(String(checkScores({ materials: 0 })), /1 to 5/);
  assert.match(String(checkScores({ charm: 3 })), /Unknown/);
  assert.deepEqual(checkScores({ materials: "" }), {});
});

test("program totals: awarded counts, recommendations are likely, and full awards left account for both", () => {
  const list = [
    a(1, { status: "awarded", amount_cents: 80000 }),
    a(2, { status: "awarded", amount_cents: 50000 }),
    a(3, { status: "reviewed", recommended_cents: 80000 }),
    a(4, { status: "review" }),
    a(5, { status: "denied" }),
    a(6, { status: "awarded", amount_cents: 99900, program: "health" }),
    a(7, { status: "awarded", amount_cents: 99900, year_label: "FY26" }),
  ];
  const t = programTotals(list, "travel", "FY27", 1500000, 80000);
  assert.equal(t.awarded, 130000);
  assert.equal(t.students, 2);
  assert.equal(t.pending, 2);
  assert.equal(t.likely, 80000);
  assert.equal(t.left, 1370000);
  assert.equal(t.fullAwardsLeft, 16, "($13,700 − $800 likely) ÷ $800");
  assert.equal(t.average, 65000);
  assert.equal(t.denied, 1);
});

test("the rota gives the next application to whoever has the fewest open reviews, then whoever waited longest", () => {
  assert.equal(nextReviewer([], []), null);
  assert.equal(nextReviewer([7, 8], []), 7, "nobody has any: the first on the rota");
  assert.equal(nextReviewer([7, 8], [{ reviewer_id: 7, status: "review" }]), 8);
  assert.equal(nextReviewer([7, 8], [{ reviewer_id: 7, status: "awarded" }]), 7, "finished reviews don't count");
  assert.equal(nextReviewer([7, 8], [], { 7: "2026-12-10", 8: "2026-12-01" }), 8, "a tie goes to whoever was given one longest ago");
  assert.equal(nextReviewer([7, 8], [], { 7: "2026-12-10" }), 8, "never given one comes first");
});

test("review deadlines: overdue, due within two days, or fine", () => {
  assert.equal(dueState(null, "2026-12-18"), "none");
  assert.equal(dueState("2026-12-17", "2026-12-18"), "late");
  assert.equal(dueState("2026-12-20", "2026-12-18"), "soon");
  assert.equal(dueState("2026-12-21", "2026-12-18"), "ok");
});
