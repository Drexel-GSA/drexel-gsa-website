import assert from "node:assert/strict";
import { test } from "node:test";
import { everyoneVoted, isChoice, isMotionKind, kindOf, minutesLine, outcome, secretByDefault, timeLeft } from "../../web/components/portal-advanced/vote-rules.ts";

test("majority of the board counts everyone who can vote, not only those who voted", () => {
  assert.equal(outcome("board_majority", { yes: 5, no: 0, abstain: 0 }, 10).result, "failed");
  assert.equal(outcome("board_majority", { yes: 6, no: 0, abstain: 0 }, 10).result, "passed");
  assert.equal(outcome("board_majority", { yes: 4, no: 4, abstain: 0 }, 10).result, "tie");
  assert.match(outcome("board_majority", { yes: 3, no: 1, abstain: 0 }, 10).reason, /needed 6/);
});

test("simple majority needs half the board to vote, and a tie goes to the Advisory Board", () => {
  assert.equal(outcome("majority", { yes: 3, no: 1, abstain: 0 }, 10).result, "failed");
  assert.match(outcome("majority", { yes: 3, no: 1, abstain: 0 }, 10).reason, /Not enough votes/);
  assert.equal(outcome("majority", { yes: 3, no: 1, abstain: 1 }, 10).result, "passed");
  assert.equal(outcome("majority", { yes: 2, no: 2, abstain: 1 }, 10).result, "tie");
  assert.match(outcome("majority", { yes: 2, no: 2, abstain: 1 }, 10).reason, /§3\.10/);
  assert.equal(outcome("majority", { yes: 1, no: 3, abstain: 1 }, 10).result, "failed");
  // Nobody said yes or no: that is no vote at all, not a tie.
  assert.equal(outcome("majority", { yes: 0, no: 0, abstain: 6 }, 10).result, "failed");
});

test("two-thirds ignores abstentions and needs at least one yes", () => {
  assert.equal(outcome("two_thirds", { yes: 4, no: 2, abstain: 3 }, 10).result, "passed");
  assert.equal(outcome("two_thirds", { yes: 3, no: 2, abstain: 3 }, 10).result, "failed");
  assert.equal(outcome("two_thirds", { yes: 0, no: 0, abstain: 6 }, 10).result, "failed");
  assert.equal(outcome("two_thirds", { yes: 4, no: 0, abstain: 0 }, 10).result, "failed", "under quorum");
});

test("unanimous needs every voter to say yes", () => {
  assert.equal(outcome("unanimous", { yes: 5, no: 0, abstain: 0 }, 5).result, "passed");
  assert.equal(outcome("unanimous", { yes: 4, no: 0, abstain: 1 }, 5).result, "failed");
  assert.equal(outcome("unanimous", { yes: 0, no: 0, abstain: 0 }, 0).result, "failed");
});

test("defaults: votes about people are secret, and each kind has a rule", () => {
  assert.equal(secretByDefault("appointment"), true);
  assert.equal(secretByDefault("removal"), true);
  assert.equal(secretByDefault("amendment"), false);
  assert.equal(kindOf("advisor").rule, "unanimous");
  assert.equal(kindOf("nonsense").key, "other");
  assert.equal(isMotionKind("budget"), true);
  assert.equal(isMotionKind("coup"), false);
  assert.equal(isChoice("abstain"), true);
  assert.equal(isChoice("maybe"), false);
  assert.equal(everyoneVoted(3, 3), true);
  assert.equal(everyoneVoted(2, 3), false);
  assert.equal(everyoneVoted(0, 0), false);
});

test("the line for the minutes names the sections, the count and the kind of ballot", () => {
  const line = minutesLine({ title: "Appoint a new Chair", refs: "bylaws/4.4", secret: true, rule: "board_majority" }, { yes: 7, no: 1, abstain: 1 }, 10, { result: "passed" });
  assert.equal(line, "Motion: Appoint a new Chair (§4.4). Passed, 7–1 with 1 abstaining; 9 of 10 voted; majority of the board; secret ballot.");
  const tie = minutesLine({ title: "Buy a banner", refs: "", secret: false, rule: "majority" }, { yes: 3, no: 3, abstain: 0 }, 10, { result: "tie", tiebreak: "failed" });
  assert.match(tie, /^Motion: Buy a banner\. Tied; the Advisory Board broke the tie against: failed, 3–3; 6 of 10 voted; simple majority; recorded vote\.$/);
});

test("time left reads in days, hours or minutes", () => {
  const now = Date.parse("2026-01-10T12:00:00Z");
  assert.equal(timeLeft("2026-01-13T12:00:00Z", now), "3 days");
  assert.equal(timeLeft("2026-01-11T13:00:00Z", now), "25 hours");
  assert.equal(timeLeft("2026-01-10T13:00:00Z", now), "1 hour");
  assert.equal(timeLeft("2026-01-10T12:40:00Z", now), "40 minutes");
  assert.equal(timeLeft("2026-01-10T12:00:20Z", now), "1 minute");
  assert.equal(timeLeft("2026-01-10T11:00:00Z", now), "closed");
});
