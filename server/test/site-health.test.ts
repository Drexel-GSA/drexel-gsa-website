import assert from "node:assert/strict";
import { test } from "node:test";
import { collectLinks, contentAudit, hourly, latestRuns, pageIssues, parseMeta, securityHeaders, uptimeSummary, type SiteEvent } from "../site-health.ts";

test("page tags are read from HTML", () => {
  const m = parseMeta(`<html lang="en"><head><title>Events &amp; more | Drexel GSA</title><meta name="description" content="What's on"><meta property="og:image" content="https://x/og.png"><link rel="canonical" href="https://drexelgsa.pages.dev/events/"><meta name="robots" content="noindex"></head><body><h1>Events</h1><img src="a.png"><img src="b.png" alt=""></body></html>`);
  assert.equal(m.title, "Events & more | Drexel GSA");
  assert.equal(m.description, "What's on");
  assert.equal(m.ogImage, "https://x/og.png");
  assert.equal(m.canonical, "https://drexelgsa.pages.dev/events/");
  assert.equal(m.noindex, true);
  assert.equal(m.h1, 1);
  assert.equal(m.imagesNoAlt, 1);
  assert.deepEqual(pageIssues(m), ["1 image without alt text"]);
  assert.ok(pageIssues(parseMeta("<html><body></body></html>")).includes("No page title"));
});

test("security headers", () => {
  const h = securityHeaders(new Headers({ "strict-transport-security": "max-age=1", "content-security-policy": "default-src 'self'; frame-ancestors 'none'", "x-content-type-options": "nosniff" }));
  const by = Object.fromEntries(h.map((x) => [x.name, x.ok]));
  assert.equal(by["Strict-Transport-Security"], true);
  assert.equal(by["Frame protection"], true);
  assert.equal(by["Referrer-Policy"], false);
});

test("uptime summary, outages and hourly buckets", () => {
  const t0 = Date.parse("2027-01-10T00:00:00Z");
  const rows = [0, 5, 10, 15, 20].map((m, i) => ({ at: new Date(t0 + m * 60_000).toISOString(), target: "/", ok: i === 2 || i === 3 ? 0 : 1, status: i === 2 || i === 3 ? 502 : 200, ms: 100 + i * 10 }));
  const u = uptimeSummary(rows, "/", t0 - 1);
  assert.equal(u.checks, 5);
  assert.equal(u.availability, 0.6);
  assert.equal(u.incidents.length, 1);
  assert.equal(u.incidents[0].checks, 2);
  assert.equal(u.incidents[0].to, rows[4].at);
  assert.equal(u.p50, 110);
  const b = hourly(rows, "/", 2, t0 + 2 * 3_600_000);
  assert.equal(b[0].total, 5);
  assert.equal(b[0].ok, 3);
  assert.equal(uptimeSummary([], "/", 0).availability, null);
});

test("content audit flags what visitors would notice", () => {
  const now = new Date("2027-01-01T12:00:00Z");
  const ev = (over: Partial<SiteEvent>): SiteEvent => ({ title: "E", slug: "e", startsAt: "2027-01-15T22:00:00Z", endsAt: null, status: "scheduled", hasImage: true, hasSummary: true, venue: "Race Lawn", registrationUrl: "https://x", gallery: 0, updatedAt: "", dates: null, ...over });
  const a = contentAudit([ev({ title: "Winter Chill", hasImage: false }), ev({ title: "No date", startsAt: null }), ev({ title: "Old", startsAt: "2026-11-20T22:00:00Z" })], [{ kind: "Resource", title: "R", url: null, verifiedOn: "2025-01-01" }], now);
  assert.equal(a.upcoming, 1);
  assert.equal(a.next30, 1);
  assert.equal(a.problems[0].severity, "high");
  const whats = a.problems.map((p) => `${p.what}: ${p.item}`);
  assert.ok(whats.includes("Upcoming event has no image: Winter Chill"));
  assert.ok(whats.includes("Event has no date: No date"));
  assert.ok(whats.includes("Past event has no photos yet: Old"));
  assert.ok(whats.includes("Resource has no link: R"));
  assert.ok(whats.includes("Resource not checked in over a year: R"));
});

test("links are collected once, https only", () => {
  const future = new Date(Date.now() + 86_400_000).toISOString();
  const l = collectLinks({ events: [{ title: "A", slug: "a", startsAt: future, endsAt: null, status: null, hasImage: true, hasSummary: true, venue: null, registrationUrl: "https://dragonlink.drexel.edu/e/1", gallery: 0, updatedAt: "", dates: null }], resources: [{ title: "R", url: "http://insecure", verifiedOn: null }, { title: "S", url: "https://dragonlink.drexel.edu/e/1", verifiedOn: null }], organizations: [], settings: { dragonLinkUrl: "https://dragonlink.drexel.edu/gsa", social: ["https://instagram.com/drexelgsa"], eboard: null } });
  assert.deepEqual(l.map((x) => x.url), ["https://dragonlink.drexel.edu/e/1", "https://dragonlink.drexel.edu/gsa", "https://instagram.com/drexelgsa"]);
});

test("latest GitHub run per workflow", () => {
  const w = latestRuns([
    { name: "Check", status: "completed", conclusion: "success", created_at: "2026-12-22T10:00:00Z", html_url: "u1", head_sha: "95188ccc6096" },
    { name: "Check", status: "completed", conclusion: "failure", created_at: "2026-12-21T10:00:00Z", html_url: "u0" },
    { name: "GSA encrypted backup", status: "in_progress", conclusion: null, created_at: "2026-12-23T08:23:00Z", html_url: "u2" },
  ]);
  const check = w.find((x) => x.name === "Check")!;
  assert.equal(check.last.sha, "95188cc");
  assert.equal(check.recentFailures, 1);
  assert.equal(w.find((x) => x.name === "GSA encrypted backup")!.last.status, "in_progress");
});
