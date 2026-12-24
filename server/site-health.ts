/**
 * Site health ("observability") for the public website. Read-only checks:
 * page probes (status, speed, size, SEO tags), security headers, Sanity content quality,
 * uptime history recorded by the workflow Worker every 5 minutes, and GitHub build/backup runs.
 * Never returns tokens, provider error bodies, or personal data.
 */
import type { D1Database } from "./types.ts";

export const DEFAULT_SITE = "https://drexelgsa.pages.dev";

/** Public pages to probe, in display order. `api` marks the Functions backend. */
export const PROBES: { path: string; label: string; kind: "page" | "feed" | "api" | "seo" | "missing" }[] = [
  { path: "/", label: "Home", kind: "page" },
  { path: "/events/", label: "Events", kind: "page" },
  { path: "/about/", label: "About", kind: "page" },
  { path: "/board/", label: "Board", kind: "page" },
  { path: "/get-involved/", label: "Get involved", kind: "page" },
  { path: "/resources/", label: "Resources", kind: "page" },
  { path: "/organizations/", label: "Organizations", kind: "page" },
  { path: "/gallery/", label: "Gallery", kind: "page" },
  { path: "/governance/", label: "Governance", kind: "page" },
  { path: "/campus-map/", label: "Campus map", kind: "page" },
  { path: "/privacy/", label: "Privacy", kind: "page" },
  { path: "/events.ics", label: "Calendar feed", kind: "feed" },
  { path: "/sitemap.xml", label: "Sitemap", kind: "seo" },
  { path: "/robots.txt", label: "robots.txt", kind: "seo" },
  { path: "/api/session", label: "Backend (Functions)", kind: "api" },
  { path: "/this-page-should-not-exist-gsa-health", label: "404 page", kind: "missing" },
];

/** What the Worker records every 5 minutes. */
export const UPTIME_TARGETS = ["/", "/events/", "/api/session"] as const;

export type Probe = { path: string; label: string; kind: string; status: number; ok: boolean; ms: number; bytes: number; error?: string; meta?: PageMeta; issues: string[] };
export type PageMeta = { title: string | null; description: string | null; ogImage: string | null; canonical: string | null; noindex: boolean; h1: number; imagesNoAlt: number; lang: string | null };

const attr = (tag: string, name: string) => new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(2).find((v) => v !== undefined) ?? null;
const metaTag = (html: string, key: "name" | "property", value: string) => {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) if ((attr(m[0], key) ?? "").toLowerCase() === value) return attr(m[0], "content");
  return null;
};
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

/** SEO and accessibility basics from a page's HTML. */
export function parseMeta(html: string): PageMeta {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const canonical = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).find((t) => (attr(t, "rel") ?? "").toLowerCase() === "canonical");
  const robots = metaTag(html, "name", "robots") ?? "";
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  return {
    title: title ? decode(title) : null,
    description: metaTag(html, "name", "description"),
    ogImage: metaTag(html, "property", "og:image"),
    canonical: canonical ? attr(canonical, "href") : null,
    noindex: /noindex/i.test(robots),
    h1: (html.match(/<h1\b/gi) ?? []).length,
    imagesNoAlt: imgs.filter((t) => attr(t, "alt") === null).length,
    lang: /<html\b[^>]*\blang\s*=\s*"([^"]+)"/i.exec(html)?.[1] ?? null,
  };
}

export function pageIssues(m: PageMeta): string[] {
  const out: string[] = [];
  if (!m.title) out.push("No page title");
  else if (m.title.length > 65) out.push(`Title is long (${m.title.length} characters)`);
  if (!m.description) out.push("No meta description");
  else if (m.description.length > 170) out.push("Description is long");
  if (!m.ogImage) out.push("No share image (og:image)");
  if (m.h1 === 0) out.push("No main heading (h1)");
  if (m.h1 > 1) out.push(`${m.h1} main headings (h1)`);
  if (m.imagesNoAlt) out.push(`${m.imagesNoAlt} image${m.imagesNoAlt === 1 ? "" : "s"} without alt text`);
  if (!m.lang) out.push("No page language");
  return out;
}

export async function probe(base: string, p: (typeof PROBES)[number], fetcher: typeof fetch = fetch, timeoutMs = 10_000): Promise<Probe> {
  const start = Date.now();
  try {
    const res = await fetcher(base + p.path, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { "user-agent": "GSA-site-health/1.0" } });
    const body = await res.text();
    const ms = Date.now() - start;
    const expected = p.kind === "missing" ? res.status === 404 : res.status >= 200 && res.status < 400;
    const issues: string[] = [];
    let meta: PageMeta | undefined;
    if (p.kind === "page" && res.ok) {
      meta = parseMeta(body);
      issues.push(...pageIssues(meta));
    }
    if (p.kind === "missing" && res.status !== 404) issues.push(`Missing pages return ${res.status}, not 404`);
    if (p.kind === "feed" && res.ok && !body.includes("BEGIN:VCALENDAR")) issues.push("Not a valid calendar file");
    if (p.kind === "page" && ms > 3000) issues.push(`Slow: ${(ms / 1000).toFixed(1)}s`);
    return { path: p.path, label: p.label, kind: p.kind, status: res.status, ok: expected, ms, bytes: body.length, meta, issues };
  } catch (e) {
    return { path: p.path, label: p.label, kind: p.kind, status: 0, ok: false, ms: Date.now() - start, bytes: 0, error: e instanceof Error && e.name === "TimeoutError" ? "Timed out" : "Unreachable", issues: ["Could not load"] };
  }
}

/** Security headers on the home page: [header, present, advice]. */
export function securityHeaders(h: Headers): { name: string; ok: boolean; value: string | null; why: string }[] {
  const csp = h.get("content-security-policy");
  const v = (n: string) => h.get(n);
  return [
    { name: "Strict-Transport-Security", ok: Boolean(v("strict-transport-security")), value: v("strict-transport-security"), why: "Forces HTTPS on return visits." },
    { name: "Content-Security-Policy", ok: Boolean(csp), value: csp ? `${csp.slice(0, 120)}${csp.length > 120 ? "…" : ""}` : null, why: "Limits where scripts and images can load from." },
    { name: "X-Content-Type-Options", ok: v("x-content-type-options") === "nosniff", value: v("x-content-type-options"), why: "Stops browsers guessing file types." },
    { name: "Frame protection", ok: Boolean(v("x-frame-options")) || /frame-ancestors/i.test(csp ?? ""), value: v("x-frame-options") ?? (/frame-ancestors[^;]*/i.exec(csp ?? "")?.[0] ?? null), why: "Stops other sites embedding GSA pages to trick clicks." },
    { name: "Referrer-Policy", ok: Boolean(v("referrer-policy")), value: v("referrer-policy"), why: "Keeps full page addresses private when following links." },
    { name: "Permissions-Policy", ok: Boolean(v("permissions-policy")), value: v("permissions-policy")?.slice(0, 120) ?? null, why: "Turns off camera, microphone and location by default." },
  ];
}

// ---- Uptime history --------------------------------------------------------------------------------

export type Check = { at: string; target: string; ok: number; status: number; ms: number };

const pct = (sorted: number[], q: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0);

/** Availability and speed for a window, plus outages (runs of consecutive failures). */
export function uptimeSummary(rows: Check[], target: string, sinceMs: number) {
  const r = rows.filter((x) => x.target === target && Date.parse(x.at) >= sinceMs).sort((a, b) => a.at.localeCompare(b.at));
  const okMs = r.filter((x) => x.ok).map((x) => x.ms).sort((a, b) => a - b);
  const incidents: { from: string; to: string; checks: number; status: number }[] = [];
  for (const x of r) {
    const last = incidents[incidents.length - 1];
    if (!x.ok) {
      if (last && last.to === "__open") { last.checks++; last.status = x.status; }
      else incidents.push({ from: x.at, to: "__open", checks: 1, status: x.status });
    } else if (last && last.to === "__open") last.to = x.at;
  }
  for (const i of incidents) if (i.to === "__open") i.to = "ongoing";
  return {
    target,
    checks: r.length,
    availability: r.length ? r.filter((x) => x.ok).length / r.length : null,
    p50: pct(okMs, 0.5),
    p95: pct(okMs, 0.95),
    last: r[r.length - 1] ?? null,
    incidents: incidents.slice(-10).reverse(),
  };
}

/** Hourly buckets for a sparkline: [{hour, ok, total, ms}]. */
export function hourly(rows: Check[], target: string, hours: number, now = Date.now()) {
  const start = now - hours * 3_600_000;
  const b = Array.from({ length: hours }, (_, i) => ({ hour: new Date(start + i * 3_600_000).toISOString(), ok: 0, total: 0, ms: 0 }));
  for (const x of rows) {
    if (x.target !== target) continue;
    const i = Math.floor((Date.parse(x.at) - start) / 3_600_000);
    if (i < 0 || i >= hours) continue;
    b[i].total++;
    if (x.ok) { b[i].ok++; b[i].ms += x.ms; }
  }
  return b.map((x) => ({ hour: x.hour, total: x.total, ok: x.ok, ms: x.ok ? Math.round(x.ms / x.ok) : 0 }));
}

/** Records one round of uptime checks (called by the Worker cron). Keeps 35 days. */
export async function recordUptime(db: D1Database, base: string, fetcher: typeof fetch = fetch, now = new Date()) {
  const at = now.toISOString();
  const results = await Promise.all(
    UPTIME_TARGETS.map(async (path) => {
      const start = Date.now();
      try {
        const res = await fetcher(base + path, { redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { "user-agent": "GSA-uptime/1.0" } });
        await res.arrayBuffer();
        return { path, ok: res.status >= 200 && res.status < 400 ? 1 : 0, status: res.status, ms: Date.now() - start };
      } catch {
        return { path, ok: 0, status: 0, ms: Date.now() - start };
      }
    }),
  );
  await db.batch([
    ...results.map((r) => db.prepare("INSERT INTO site_checks (at, target, ok, status, ms) VALUES (?1, ?2, ?3, ?4, ?5)").bind(at, r.path, r.ok, r.status, r.ms)),
    ...(now.getUTCMinutes() < 5 ? [db.prepare("DELETE FROM site_checks WHERE at < ?1").bind(new Date(now.getTime() - 35 * 86_400_000).toISOString())] : []),
  ]);
  return results;
}

// ---- Content quality (Sanity, public data only) ----------------------------------------------------

export type SiteEvent = { title: string | null; slug: string | null; startsAt: string | null; endsAt: string | null; status: string | null; hasImage: boolean; hasSummary: boolean; venue: string | null; registrationUrl: string | null; gallery: number; updatedAt: string; dates: { startsAt: string | null }[] | null };
export type Listing = { title: string | null; url: string | null; verifiedOn: string | null };

export const CONTENT_QUERY = `{
  "counts": {
    "events": count(*[_type == "event"]),
    "posts": count(*[_type == "post"]),
    "resources": count(*[_type == "resource"]),
    "organizations": count(*[_type == "organization"]),
    "boardTerms": count(*[_type == "boardTerm"]),
    "documents": count(*[_type == "governingDocument"]),
    "images": count(*[_type == "sanity.imageAsset"]),
    "files": count(*[_type == "sanity.fileAsset"])
  },
  "events": *[_type == "event"]{ title, "slug": slug.current, startsAt, endsAt, status, "hasImage": defined(image.asset), "hasSummary": defined(summary), venue, registrationUrl, "gallery": count(gallery), "updatedAt": _updatedAt, "dates": dates[]{ startsAt } },
  "resources": *[_type == "resource"]{ title, url, verifiedOn },
  "organizations": *[_type == "organization"]{ title, url, verifiedOn },
  "recent": *[!(_id in path("drafts.**")) && !(_type match "sanity.*") && !(_type match "system.*")] | order(_updatedAt desc)[0...8]{ _type, "title": coalesce(title, name, _type), "updatedAt": _updatedAt },
  "settings": *[_type == "siteSettings"][0]{ dragonLinkUrl, "social": socialLinks[].url, "eboard": eboardApplication.url }
}`;

const start = (e: SiteEvent) => e.startsAt ?? e.dates?.map((d) => d.startsAt).filter(Boolean).sort()[0] ?? null;

/** Content problems a visitor would notice. */
export function contentAudit(events: SiteEvent[], listings: (Listing & { kind: string })[], now = new Date()) {
  const t = now.getTime();
  const upcoming = events.filter((e) => { const s = start(e); return s && Date.parse(s) >= t; }).sort((a, b) => (start(a) ?? "").localeCompare(start(b) ?? ""));
  const past = events.filter((e) => { const s = start(e); return s && Date.parse(s) < t; });
  const problems: { severity: "high" | "medium" | "low"; what: string; item: string; slug?: string | null }[] = [];
  for (const e of events) {
    const name = e.title ?? "(untitled event)";
    if (!start(e)) problems.push({ severity: "high", what: "Event has no date", item: name, slug: e.slug });
    if (!e.slug) problems.push({ severity: "high", what: "Event has no web address (slug)", item: name });
  }
  for (const e of upcoming) {
    const name = e.title ?? "(untitled event)";
    if (!e.hasImage) problems.push({ severity: "medium", what: "Upcoming event has no image", item: name, slug: e.slug });
    if (!e.hasSummary) problems.push({ severity: "medium", what: "Upcoming event has no summary", item: name, slug: e.slug });
    if (!e.venue) problems.push({ severity: "medium", what: "Upcoming event has no location", item: name, slug: e.slug });
    if (!e.registrationUrl) problems.push({ severity: "low", what: "Upcoming event has no registration link", item: name, slug: e.slug });
  }
  for (const e of past) {
    const s = start(e)!;
    if ((e.status ?? "scheduled") === "scheduled" && e.gallery === 0 && t - Date.parse(s) > 14 * 86_400_000 && t - Date.parse(s) < 120 * 86_400_000) {
      problems.push({ severity: "low", what: "Past event has no photos yet", item: e.title ?? "(untitled event)", slug: e.slug });
    }
  }
  const staleBefore = t - 365 * 86_400_000;
  for (const l of listings) {
    if (!l.url) problems.push({ severity: "low", what: `${l.kind} has no link`, item: l.title ?? "(untitled)" });
    if (!l.verifiedOn || Date.parse(l.verifiedOn) < staleBefore) problems.push({ severity: "low", what: `${l.kind} not checked in over a year`, item: l.title ?? "(untitled)" });
  }
  const order = { high: 0, medium: 1, low: 2 };
  problems.sort((a, b) => order[a.severity] - order[b.severity]);
  const next30 = upcoming.filter((e) => Date.parse(start(e)!) < t + 30 * 86_400_000).length;
  return {
    upcoming: upcoming.length,
    next30,
    past: past.length,
    nextEvent: upcoming[0] ? { title: upcoming[0].title, startsAt: start(upcoming[0]), slug: upcoming[0].slug } : null,
    lastEvent: past.sort((a, b) => (start(b) ?? "").localeCompare(start(a) ?? ""))[0]?.title ?? null,
    photos: events.reduce((n, e) => n + (e.gallery || 0), 0),
    problems,
  };
}

/** Every outbound link worth checking, de-duplicated, https only, at most `max`. */
export function collectLinks(data: { events: SiteEvent[]; resources: Listing[]; organizations: Listing[]; settings: { dragonLinkUrl?: string | null; social?: (string | null)[] | null; eboard?: string | null } | null }, max = 60) {
  const out = new Map<string, string>();
  const add = (url: string | null | undefined, where: string) => {
    if (!url || !/^https:\/\//i.test(url) || out.has(url)) return;
    out.set(url, where);
  };
  const now = Date.now();
  for (const e of data.events) if (start(e) && Date.parse(start(e)!) >= now) add(e.registrationUrl, `Event: ${e.title ?? ""}`);
  add(data.settings?.dragonLinkUrl, "Site settings: DragonLink");
  add(data.settings?.eboard, "Site settings: E-board application");
  for (const s of data.settings?.social ?? []) add(s, "Site settings: social link");
  for (const r of data.resources) add(r.url, `Resource: ${r.title ?? ""}`);
  for (const o of data.organizations) add(o.url, `Organization: ${o.title ?? ""}`);
  return [...out].slice(0, max).map(([url, where]) => ({ url, where }));
}

/** HEAD (then GET) each link with a short timeout, a few at a time. */
export async function checkLinks(links: { url: string; where: string }[], fetcher: typeof fetch = fetch, concurrency = 6) {
  const results: { url: string; where: string; status: number; ok: boolean; note?: string }[] = [];
  let i = 0;
  const worker = async () => {
    while (i < links.length) {
      const l = links[i++];
      let status = 0;
      let note: string | undefined;
      for (const method of ["HEAD", "GET"]) {
        try {
          const res = await fetcher(l.url, { method, redirect: "follow", signal: AbortSignal.timeout(8_000), headers: { "user-agent": "Mozilla/5.0 (GSA link check)" } });
          status = res.status;
          if (method === "GET") await res.body?.cancel();
          if (status < 400 || ![403, 405, 501].includes(status)) break;
        } catch (e) {
          note = e instanceof Error && e.name === "TimeoutError" ? "Timed out" : "Unreachable";
        }
      }
      // Many sites (Instagram, LinkedIn) block automated checks with 403/429/999: treat those as "can't tell", not broken.
      const blocked = [401, 403, 429, 999].includes(status);
      results.push({ url: l.url, where: l.where, status, ok: (status >= 200 && status < 400) || blocked, note: blocked ? "Site blocks automated checks" : status === 0 ? note : undefined });
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, links.length) }, worker));
  return results.sort((a, b) => Number(a.ok) - Number(b.ok));
}

// ---- GitHub Actions (build checks, daily rebuild, backups) ------------------------------------------

export type Run = { name: string; status: string; conclusion: string | null; created_at: string; html_url: string; head_sha?: string; event?: string };

/** Latest run per workflow, from the GitHub API's list. */
export function latestRuns(runs: Run[]) {
  const by = new Map<string, Run[]>();
  for (const r of runs) by.set(r.name, [...(by.get(r.name) ?? []), r]);
  return [...by].map(([name, rs]) => {
    const sorted = rs.sort((a, b) => b.created_at.localeCompare(a.created_at));
    const last = sorted[0];
    const done = sorted.filter((r) => r.status === "completed");
    return {
      name,
      last: { status: last.status, conclusion: last.conclusion, at: last.created_at, url: last.html_url, sha: last.head_sha?.slice(0, 7) ?? null },
      recentFailures: done.slice(0, 10).filter((r) => r.conclusion !== "success").length,
      recent: done.slice(0, 10).length,
    };
  });
}
