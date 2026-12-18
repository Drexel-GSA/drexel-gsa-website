import assert from "node:assert/strict";
import { test } from "node:test";
import { blank, body, buildEmail, emailProblems, inline, preset, safeUrl, type Email } from "../../web/lib/email.ts";

test("only https and mailto links are allowed; images need https", () => {
  assert.equal(safeUrl("https://drexel.edu/x?a=1&b=2"), "https://drexel.edu/x?a=1&b=2");
  assert.equal(safeUrl("mailto:gsa@drexel.edu"), "mailto:gsa@drexel.edu");
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("http://drexel.edu"), null);
  assert.equal(safeUrl("mailto:gsa@drexel.edu", true), null);
  assert.equal(safeUrl('https://x.com/"onload="x'), null);
});

test("typed text is escaped and simple formatting works", () => {
  assert.equal(inline("<b>hi</b> & **bold** *it*"), "&lt;b&gt;hi&lt;/b&gt; &amp; <strong>bold</strong> <em>it</em>");
  assert.match(inline("[Tickets](https://a.com/?x=1&y=2)"), /<a href="https:\/\/a\.com\/\?x=1&amp;y=2"/);
  assert.equal(inline("[bad](javascript:alert(1))"), "[bad](javascript:alert(1))");
  assert.equal(body("a\nb\n\n- one\n- two"), "a<br>b<br><br>&bull; one<br>&bull; two");
});

test("builds a full email with the GSA banner and footer", () => {
  const e: Email = { subject: "Grab a paddle!", heading: "Paddle <Day>", blocks: [{ ...blank("button"), label: "Go", url: "https://x.com" } as never] };
  const html = buildEmail(e);
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /<title>Grab a paddle!<\/title>/);
  assert.match(html, /Paddle &lt;Day&gt;/);
  assert.match(html, /GSA_Banner\.png/);
  assert.match(html, /signoff GRADS/);
  assert.match(html, /Campus Resources/);
  assert.match(html, /href="https:\/\/drexel\.edu\/publicsafety"/);
  assert.match(html, /Drexel Counseling Center/);
  assert.ok(html.indexOf("Campus Resources") < html.indexOf("There are many ways"));
  assert.match(html, /href="https:\/\/x\.com"/);
  assert.match(html, /href="https:\/\/drexelgsa\.pages\.dev\/about\/"/);
  assert.doesNotMatch(html, /\{\{|trk\/click|Bucks/);
});

test("problems list catches missing pieces", () => {
  const e = preset("event");
  const p = emailProblems(e);
  assert.ok(p.includes("Add a subject line."));
  assert.ok(p.some((x) => x.includes("upload a picture")));
  assert.ok(p.some((x) => x.includes("button needs a link")));
  assert.deepEqual(emailProblems({ subject: "s", heading: "h", blocks: [] }), []);
});

import { parseAiEmail } from "../email-ai.ts";

test("AI replies are checked: no made-up links or pictures", () => {
  const current: Email = { subject: "Old", heading: "H", blocks: [{ id: "keep", kind: "image", url: "https://cdn.sanity.io/a.jpg", alt: "p", width: 350 }] };
  const reply = JSON.stringify({
    email: {
      subject: "Skate Night",
      heading: "GSA Skate Night",
      blocks: [
        { id: "keep", kind: "image", url: "https://cdn.sanity.io/a.jpg", alt: "Poster", width: 350 },
        { kind: "image", url: "https://evil.com/x.png", alt: "x", width: 300 },
        { kind: "text", heading: "Hi", icon: "🎉", body: "See [tickets](https://fake.com) and [form](https://forms.gle/abc)" },
        { kind: "button", label: "Buy", url: "https://fake.com/buy" },
        { kind: "button", label: "Mail", url: "mailto:dsogsa@drexel.edu" },
        { kind: "script", x: 1 },
      ],
    },
    note: "Filled it in.",
  });
  const r = parseAiEmail(`Sure! ${reply}`, current, "Tickets form https://forms.gle/abc, questions to dsogsa@drexel.edu");
  assert.ok(r);
  assert.equal(r.email.subject, "Skate Night");
  assert.equal(r.email.blocks.length, 4);
  assert.equal(r.email.blocks[0].id, "keep");
  const text = r.email.blocks[1];
  assert.equal(text.kind === "text" && text.body, "See tickets and [form](https://forms.gle/abc)");
  const [b1, b2] = r.email.blocks.slice(2);
  assert.equal(b1.kind === "button" && b1.url, "");
  assert.equal(b2.kind === "button" && b2.url, "mailto:dsogsa@drexel.edu");
  assert.equal(parseAiEmail("no json here", current, "x"), null);
});

test("AI replies as objects, with type instead of kind, still work", () => {
  const cur: Email = { subject: "a", heading: "b", blocks: [] };
  const r = parseAiEmail({ email: { subject: "S", heading: "H", blocks: [{ type: "Title", text: "Hi" }] } }, cur, "");
  assert.equal(r?.email.blocks[0].kind, "title");
});

import { systemPrompt } from "../email-ai.ts";

test("the AI is told how to pick a template and gets both examples", () => {
  const p = systemPrompt(new Date("2026-12-18T12:00:00Z"));
  assert.match(p, /FIRST pick the template/);
  assert.match(p, /Bucks County/);
  assert.match(p, /GSA Events This Month/);
  assert.match(p, /Friday, January 15 2027/);
  const r = parseAiEmail({ template: "event", email: { subject: "s", heading: "h", blocks: [{ kind: "divider" }] } }, { subject: "", heading: "", blocks: [] }, "");
  assert.equal(r?.template, "event");
});

import { fixWeekdays } from "../email-ai.ts";

test("weekdays are corrected in code", () => {
  assert.equal(fixWeekdays("Saturday, January 21, 2027"), "Thursday, January 21, 2027");
  assert.equal(fixWeekdays("Sun, Jan 22, 2027 and Friday, January 15, 2027"), "Fri, Jan 22, 2027 and Friday, January 15, 2027");
  assert.equal(fixWeekdays("Monday, February 30, 2027"), "Monday, February 30, 2027");
  const r = parseAiEmail({ template: "newsletter", email: { subject: "s", heading: "h", blocks: [{ kind: "details", rows: [{ label: "Date", value: "Saturday, January 21, 2027" }] }] } }, { subject: "", heading: "", blocks: [] }, "");
  const b = r?.email.blocks[0];
  assert.equal(b?.kind === "details" && b.rows[0].value, "Thursday, January 21, 2027");
});

import { websiteContext } from "../email-ai.ts";

test("website events become context, and only their links and posters are allowed", () => {
  const ctx = websiteContext([{ title: "Produce Pop-Up", slug: "produce-pop-up", summary: "Free fresh produce", about: null, startsAt: "2027-01-22T17:00:00Z", endsAt: null, venue: "Main Building", cost: null, eligibility: null, registrationUrl: "https://dragonlink.drexel.edu/event/1", status: "scheduled", image: "https://cdn.sanity.io/images/x/production/a-1x1.jpg", dates: null }]);
  assert.match(ctx.text, /Friday, January 22, 2027/);
  assert.match(ctx.text, /Where: Main Building/);
  const r = parseAiEmail(
    { template: "newsletter", email: { subject: "s", heading: "h", blocks: [
      { kind: "image", url: "https://cdn.sanity.io/images/x/production/a-1x1.jpg?w=700&fm=jpg", alt: "p", width: 350 },
      { kind: "button", label: "RSVP", url: "https://dragonlink.drexel.edu/event/1" },
      { kind: "button", label: "More", url: "https://drexelgsa.pages.dev/events/produce-pop-up/" },
      { kind: "button", label: "Fake", url: "https://dragonlink.drexel.edu/event/999" },
    ] } },
    { subject: "", heading: "", blocks: [] }, "", ctx);
  const b = r!.email.blocks;
  assert.equal(b.length, 4);
  assert.equal(b[0].kind, "image");
  assert.deepEqual(b.slice(1).map((x) => (x.kind === "button" ? x.url : "")), ["https://dragonlink.drexel.edu/event/1", "https://drexelgsa.pages.dev/events/produce-pop-up/", ""]);
});

import { EXAMPLES, pickExamples } from "../email-examples.ts";

test("past emails: one newsletter and one event email are picked, with no test notes or footer", () => {
  assert.equal(EXAMPLES.length, 10);
  for (const e of EXAMPLES) {
    assert.match(e.text, /^Dear Graduate Students/);
    assert.doesNotMatch(e.text, /ms5847|test email|signoff GRADS|Campus Resources/i);
  }
  const p = pickExamples("Hersheypark trip tickets, Produce Pop-Up, Halloween movie night");
  assert.deepEqual(p.map((e) => e.template), ["newsletter", "event"]);
  assert.equal(p[0].id, "0b84dc7f");
  const prompt = systemPrompt(new Date(), "--- Past newsletter email");
  assert.match(prompt, /never copy facts/);
});

import { monthRange } from "../email-ai.ts";

test("month ranges follow Philadelphia time", () => {
  assert.deepEqual(monthRange("2027-01"), { start: "2027-01-01T04:00:00.000Z", end: "2027-02-01T05:00:00.000Z", label: "January 2027" });
  assert.equal(monthRange("2027-13"), null);
  assert.equal(monthRange("Jan"), null);
});
