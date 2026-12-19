import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readBlocks } from "../../web/components/portal-advanced/training-rules.ts";

// The lessons shipped in migrations must pass the same checks as lessons written in the portal.
const drafts = (file: string) =>
  [...readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8").matchAll(/draft = '((?:[^']|'')*)'[^;]*WHERE slug = '([^']+)'/g)].map((m) => ({ slug: m[2], blocks: JSON.parse(m[1].replaceAll("''", "'")) as unknown }));

test("the how-to lessons are complete, valid lessons with something to practise and a graded question", () => {
  const lessons = drafts("0012_advanced_lessons.sql").filter(l => ["dragonlink-events", "purchasing", "sorc-card", "website-publishing"].includes(l.slug));
  assert.deepEqual(lessons.map((l) => l.slug).sort(), ["dragonlink-events", "purchasing", "sorc-card", "website-publishing"]);
  for (const l of lessons) {
    const blocks = readBlocks(l.blocks);
    assert.ok(blocks.length >= 8, l.slug);
    assert.ok(blocks.some((b) => b.type === "quiz"), `${l.slug} has a quiz`);
    assert.ok(blocks.some((b) => b.type === "scenario" || b.type === "sort"), `${l.slug} has practice`);
  }
});

test("lessons name roles, not people, and carry no account numbers", () => {
  const text = readFileSync(new URL("../migrations/0012_advanced_lessons.sql", import.meta.url), "utf8");
  assert.doesNotMatch(text, /\b17-\d/);
  assert.doesNotMatch(text, /@(?!drexel\.edu)\w/);
});
