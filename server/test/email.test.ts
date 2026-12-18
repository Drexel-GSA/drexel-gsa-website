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
