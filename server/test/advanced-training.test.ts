import assert from "node:assert/strict";
import { test } from "node:test";
import { CATEGORIES, fileIds, forDepartment, isCategory, personalDue, forLearner, grade, readBlocks, sniffTraining, toSteps, videoEmbed, type Block } from "../../web/components/portal-advanced/training-rules.ts";

const quiz = (id: string, correct: number[]): Block => ({ id, type: "quiz", question: "Q?", choices: ["a", "b", "c"], correct, why: "Because." });

test("lessons are checked, and drafts may be half written", () => {
  assert.throws(() => readBlocks([{ id: "a", type: "text", text: "" }]), /Block 1 \(Text\): the text is empty\.$/);
  assert.deepEqual(readBlocks([{ id: "a", type: "text", text: "" }], true), [{ id: "a", type: "text", text: "" }]);
  assert.throws(() => readBlocks([{ id: "a", type: "text", text: "x" }, { id: "a", type: "text", text: "y" }]), /id is used by another block/);
  assert.throws(() => readBlocks([{ id: "a", type: "script", text: "x" }]), /doesn't know this kind/);
  assert.throws(() => readBlocks([{ id: "a", type: "video", url: "javascript:alert(1)" }]), /must start with https/);
  assert.throws(() => readBlocks([{ id: "q", type: "quiz", question: "Q", choices: ["a", "b"], correct: [] }]), /no right answer is ticked/);
  assert.deepEqual((readBlocks([{ id: "q", type: "quiz", question: "Q", choices: ["a", "b", "c"], correct: [2, 0, 9, 0] }])[0] as { correct: number[] }).correct, [0, 2]);
});

test("learners never get the answers before they check", () => {
  const learner = forLearner([quiz("q1", [1]), quiz("q2", [0, 2])]);
  assert.ok(learner.every((b) => !("correct" in b) && !("why" in b)));
  assert.deepEqual(learner.map((b) => (b as { multiple: boolean }).multiple), [false, true]);
});

test("a question is right only with exactly the right answers", () => {
  const blocks = [quiz("q1", [1]), quiz("q2", [0, 2])];
  assert.deepEqual(grade(blocks, { q1: [1], q2: [2, 0] }, 80), { results: [{ id: "q1", right: true, correct: [1], why: "Because." }, { id: "q2", right: true, correct: [0, 2], why: "Because." }], score: 100, passed: true });
  const half = grade(blocks, { q1: [1], q2: [0] }, 80);
  assert.equal(half.score, 50);
  assert.equal(half.passed, false);
  assert.equal(grade(blocks, { q1: [1, 0] }, 0).score, 0);
});

test("training for some departments only", () => {
  assert.equal(forDepartment(null, "Finance"), true);
  assert.equal(forDepartment("Finance, Executive", "finance"), true);
  assert.equal(forDepartment("Finance", "Student Life"), false);
  assert.equal(forDepartment("Finance", null), false);
});

test("video links play inside when the site allows it", () => {
  assert.equal(videoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ").embed, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
  assert.equal(videoEmbed("https://youtu.be/dQw4w9WgXcQ?t=3").embed, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
  assert.equal(videoEmbed("https://vimeo.com/123456").embed, "https://player.vimeo.com/video/123456");
  const sp = "https://drexel0.sharepoint.com/sites/gsa/_layouts/15/embed.aspx?UniqueId=abc&embed=%7B%7D";
  assert.equal(videoEmbed(sp).embed, sp);
  assert.deepEqual(videoEmbed("https://drexel0.sharepoint.com/:v:/s/gsa/EabcdEF"), { embed: null, host: "SharePoint" });
  assert.equal(videoEmbed("http://youtube.com/watch?v=dQw4w9WgXcQ").embed, null);
  assert.equal(videoEmbed("https://evil.example/embed").embed, null);
});

test("lesson files are recognised by their contents", () => {
  const b = (s: string) => new TextEncoder().encode(s);
  assert.equal(sniffTraining(b("%PDF-1.7 x"), "a.pdf")?.type, "application/pdf");
  assert.equal(sniffTraining(new Uint8Array([0x50, 0x4b, 3, 4, 0]), "deck.pptx")?.type.includes("presentation"), true);
  assert.equal(sniffTraining(new Uint8Array([0x50, 0x4b, 3, 4, 0]), "thing.zip"), null);
  assert.equal(sniffTraining(b("<svg onload=alert(1)>"), "x.png"), null);
  assert.equal(sniffTraining(b("RIFF1234WEBPVP8 "), "x.webp")?.image, true);
});

test("the newer blocks are checked too", () => {
  assert.throws(() => readBlocks([{ id: "s", type: "sort", prompt: "Sort", groups: ["A", "B"], items: [{ text: "x", group: 0 }, { text: "y", group: 5 }] }]), /item 2 isn't in a group/i);
  assert.throws(() => readBlocks([{ id: "h", type: "hotspots", file: 3, alt: "Map", spots: [{ x: 120, y: 10, title: "t", text: "x" }] }]), /off the picture/);
  assert.throws(() => readBlocks([{ id: "p", type: "steps", steps: [{ title: "Only one", text: "x" }] }]), /at least 2/);
  assert.equal((readBlocks([{ id: "c", type: "callout", tone: "nonsense", text: "Hi" }])[0] as { tone: string }).tone, "tip");
  assert.deepEqual(fileIds(readBlocks([{ id: "h", type: "hotspots", file: 3, alt: "Map", spots: [{ x: 10.04, y: 99, title: "t", text: "x" }] }])), [3]);
});

test("a lesson becomes steps: headings start one, activities stand alone", () => {
  const b = (id: string, type: string) => ({ id, type });
  const steps = toSteps([b("h1", "heading"), b("t1", "text"), b("c1", "callout"), b("h2", "heading"), b("q1", "quiz"), b("t2", "text"), b("s1", "sort"), b("q2", "quiz")]);
  assert.deepEqual(steps.map((s) => s.blocks.map((x) => x.id)), [["h1", "t1", "c1"], ["h2", "q1"], ["t2", "s1"], ["q2"]]);
  assert.deepEqual(toSteps([]), []);
});

test("categories, and training due a number of days after someone joins", () => {
  assert.equal(CATEGORIES[0].key, "essentials");
  assert.ok(isCategory("howto") && !isCategory("nonsense") && !isCategory(null));
  assert.equal(personalDue(null, 30, "2026-12-17T15:00:00Z"), "2027-01-16");
  assert.equal(personalDue("2027-03-01", 30, "2027-02-20T09:00:00Z"), "2027-03-22", "days after joining win over a fixed date");
  assert.equal(personalDue("2027-03-01", null, "2026-12-17T15:00:00Z"), "2027-03-01");
  assert.equal(personalDue(null, null, "2026-12-17T15:00:00Z"), null);
  assert.equal(personalDue("2027-03-01", 30, null), "2027-03-01");
});
