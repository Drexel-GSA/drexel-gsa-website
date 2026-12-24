import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanClick, cleanPath, dailySeries, device, isBot, referrerHost, referrerName, visitorHash } from "../site-analytics.ts";

test("only real public pages are counted", () => {
  assert.equal(cleanPath("/events?x=1"), "/events/");
  assert.equal(cleanPath("/"), "/");
  assert.equal(cleanPath("/events.ics"), "/events.ics");
  assert.equal(cleanPath("/portal/#home"), null);
  assert.equal(cleanPath("/api/hit"), null);
  assert.equal(cleanPath("//evil.com"), null);
  assert.equal(cleanPath("https://evil.com/x"), null);
  assert.equal(cleanPath("/<script>"), null);
});

test("referrers keep only the site, never the full address", () => {
  assert.equal(referrerHost("https://l.instagram.com/?u=https%3A%2F%2Fx&e=abc", "drexelgsa.pages.dev"), "instagram.com");
  assert.equal(referrerHost("https://drexelgsa.pages.dev/events/", "drexelgsa.pages.dev"), "");
  assert.equal(referrerHost("https://abc123.drexelgsa.pages.dev/", "drexelgsa.pages.dev"), "");
  assert.equal(referrerHost("android-app://com.google", "drexelgsa.pages.dev"), "");
  assert.equal(referrerName("instagram.com"), "Instagram");
  assert.equal(referrerName("nam12.safelinks.protection.outlook.com"), "Email (Outlook)");
  assert.equal(referrerName("drexel.edu"), "drexel.edu");
  assert.equal(referrerName(""), "Direct or unknown");
});

test("clicks drop query strings and personal email addresses", () => {
  assert.deepEqual(cleanClick({ k: "register", h: "https://dragonlink.drexel.edu/event/123?token=abc", l: "  RSVP   now " }, "drexelgsa.pages.dev"), { kind: "register", target: "dragonlink.drexel.edu/event/123", label: "RSVP now" });
  assert.equal(cleanClick({ k: "email", h: "mailto:dsogsa@drexel.edu?subject=Hi" }, "x")?.target, "mailto:dsogsa@drexel.edu");
  assert.equal(cleanClick({ k: "email", h: "mailto:someone@gmail.com" }, "x")?.target, "mailto:address");
  assert.equal(cleanClick({ k: "phone", h: "tel:2155551234" }, "x")?.target, "tel");
  assert.equal(cleanClick({ k: "download", h: "/files/bylaws.pdf" }, "drexelgsa.pages.dev")?.target, "/files/bylaws.pdf");
  assert.equal(cleanClick({ k: "hack", h: "https://x" }, "x"), null);
  assert.equal(cleanClick({ k: "outbound", h: "javascript:alert(1)" }, "x"), null);
});

test("devices, bots and daily visitor codes", async () => {
  assert.equal(device("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148"), "mobile");
  assert.equal(device("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)"), "tablet");
  assert.equal(device("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131"), "desktop");
  assert.equal(isBot("Googlebot/2.1"), true);
  assert.equal(isBot("GSA-uptime/1.0"), true);
  assert.equal(isBot(""), true);
  assert.equal(isBot("Mozilla/5.0 (Windows NT 10.0) Chrome/131"), false);
  const a = await visitorHash("salt", "2027-01-15", "1.2.3.4", "UA");
  assert.equal(a, await visitorHash("salt", "2027-01-15", "1.2.3.4", "UA"));
  assert.notEqual(a, await visitorHash("salt", "2027-01-16", "1.2.3.4", "UA"), "a new code every day");
  assert.ok(!a.includes("1.2.3.4"));
});

test("missing days show as zero", () => {
  const s = dailySeries([{ day: "2027-01-14", views: 5, visitors: 2 }], 3, "2027-01-15");
  assert.deepEqual(s.map((x) => [x.day, x.views]), [["2027-01-13", 0], ["2027-01-14", 5], ["2027-01-15", 0]]);
});
