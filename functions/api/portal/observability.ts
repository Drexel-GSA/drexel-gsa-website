/**
 * GET  /api/portal/observability : Site health for the public website (admins only).
 * POST /api/portal/observability : { action: "links" } checks outbound links on demand.
 * Read-only: probes public pages, reads public Sanity content, and summarizes counts from D1.
 * Returns no tokens, provider bodies, IP addresses or personal data.
 */
import { HttpError, json, portal, readJson, requireAdmin } from "../../../server/http.ts";
import { overLimit } from "../../../server/guard.ts";
import { publicQuery } from "../../../server/sanity.ts";
import {
  CONTENT_QUERY, DEFAULT_SITE, PROBES, UPTIME_TARGETS, checkLinks, collectLinks, contentAudit, hourly, latestRuns, probe, securityHeaders, uptimeSummary,
  type Check, type Listing, type Run, type SiteEvent,
} from "../../../server/site-health.ts";
import type { Env } from "../../../server/types.ts";

type Content = {
  counts: Record<string, number>;
  events: SiteEvent[];
  resources: Listing[];
  organizations: Listing[];
  recent: { _type: string; title: string; updatedAt: string }[];
  settings: { dragonLinkUrl?: string | null; social?: (string | null)[] | null; eboard?: string | null } | null;
};

const REPO = "Drexel-GSA/drexel-gsa-website";
const siteBase = (env: Env, request: Request) => (env.SITE_URL?.trim() || DEFAULT_SITE || new URL(request.url).origin).replace(/\/$/, "");

async function github(env: Env) {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/actions/runs?per_page=60&branch=main`, {
      headers: { accept: "application/vnd.github+json", "user-agent": "GSA-site-health", ...(env.GITHUB_STATUS_TOKEN ? { authorization: `Bearer ${env.GITHUB_STATUS_TOKEN}` } : {}) },
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status === 404 || res.status === 401) return { state: "private" as const, workflows: [] };
    // Anonymous GitHub requests share a small hourly limit per Cloudflare address.
    if (res.status === 403 || res.status === 429) return { state: env.GITHUB_STATUS_TOKEN ? ("unreachable" as const) : ("limited" as const), workflows: [] };
    if (!res.ok) return { state: "unreachable" as const, workflows: [] };
    const data = (await res.json()) as { workflow_runs?: Run[] };
    return { state: "ok" as const, workflows: latestRuns(data.workflow_runs ?? []) };
  } catch {
    return { state: "unreachable" as const, workflows: [] };
  }
}

async function buildInfo(base: string, env: Env) {
  try {
    const res = await fetch(`${base}/build-info.json`, { signal: AbortSignal.timeout(5_000), cf: { cacheTtl: 0 } } as RequestInit);
    if (res.ok) {
      const b = (await res.json()) as { commit?: string; branch?: string; builtAt?: string };
      return { commit: b.commit?.slice(0, 7) ?? null, branch: b.branch ?? null, builtAt: b.builtAt ?? null };
    }
  } catch { /* fall through */ }
  const sha = (env as unknown as Record<string, string | undefined>).CF_PAGES_COMMIT_SHA;
  return { commit: sha?.slice(0, 7) ?? null, branch: null, builtAt: null };
}

export const onRequestGet = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const base = siteBase(env, request);
  const now = Date.now();
  const since7 = new Date(now - 7 * 86_400_000).toISOString();
  const day = new Date(now - 86_400_000).toISOString();
  const sec7 = Math.floor(now / 1000) - 7 * 86_400;
  const sec1 = Math.floor(now / 1000) - 86_400;

  const db = env.DB;
  const q = <T>(sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).all<T>().then((r) => r.results).catch(() => [] as T[]);
  const one = <T>(sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).first<T>().catch(() => null);

  const [probes, home, content, checks, gh, build, outbox, scheduler, inbound, forms, spaces, ask, activity, signins] = await Promise.all([
    Promise.all(PROBES.map((p) => probe(base, p))),
    fetch(base + "/", { signal: AbortSignal.timeout(10_000) }).then((r) => securityHeaders(r.headers)).catch(() => []),
    publicQuery<Content>(env, CONTENT_QUERY).catch(() => null),
    q<Check>("SELECT at, target, ok, status, ms FROM site_checks WHERE at >= ?1 ORDER BY at", since7),
    github(env),
    buildInfo(base, env),
    q<{ target: string; state: string; count: number }>(
      "SELECT target, state, COUNT(*) AS count FROM (SELECT target, state FROM event_workflow_outbox UNION ALL SELECT target, state FROM workflow_website_outbox UNION ALL SELECT target, state FROM workflow_request_outbox) GROUP BY target, state",
    ),
    one<{ state: string; started_at: string; finished_at: string | null; detail: string | null }>("SELECT state, started_at, finished_at, detail FROM workflow_scheduler_state WHERE id = 1"),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM workflow_inbound_proposals WHERE state = 'pending'"),
    q<{ kind: string; status: string; n: number }>("SELECT kind, status, COUNT(*) AS n FROM requests WHERE created_at >= ?1 GROUP BY kind, status", new Date(now - 30 * 86_400_000).toISOString()),
    q<{ kind: string; status: string; n: number }>("SELECT kind, status, COUNT(*) AS n FROM org_requests WHERE created_at >= ?1 GROUP BY kind, status", new Date(now - 30 * 86_400_000).toISOString()),
    one<{ day: number; week: number }>(
      "SELECT COALESCE(SUM(CASE WHEN window_start >= ?1 THEN count END), 0) AS day, COALESCE(SUM(count), 0) AS week FROM rate_limits WHERE key LIKE 'ask:%' AND window_start >= ?2",
      sec1, sec7,
    ),
    q<{ action: string; n: number }>("SELECT action, COUNT(*) AS n FROM audit_log WHERE at >= ?1 GROUP BY action ORDER BY n DESC LIMIT 12", day),
    one<{ n: number; people: number }>("SELECT COUNT(*) AS n, COUNT(DISTINCT actor_email) AS people FROM audit_log WHERE action = 'sign_in' AND at >= ?1", since7),
  ]);

  const audit = content ? contentAudit(content.events, [...content.resources.map((r) => ({ ...r, kind: "Resource" })), ...content.organizations.map((o) => ({ ...o, kind: "Organization" }))]) : null;
  const pages = probes.filter((p) => p.kind === "page");
  const robots = probes.find((p) => p.path === "/robots.txt");
  const indexable = pages.length > 0 && !pages.some((p) => p.meta?.noindex);
  const uptime = UPTIME_TARGETS.map((t) => ({
    ...uptimeSummary(checks, t, now - 86_400_000),
    week: uptimeSummary(checks, t, now - 7 * 86_400_000).availability,
    spark: hourly(checks, t, 24, now),
  }));

  const issues: { severity: "high" | "medium" | "low"; area: string; what: string }[] = [];
  for (const p of probes) if (!p.ok) issues.push({ severity: p.kind === "page" || p.kind === "api" ? "high" : "medium", area: "Pages", what: `${p.label} ${p.status ? `returned ${p.status}` : (p.error ?? "failed")}` });
  for (const h of home) if (!h.ok) issues.push({ severity: "low", area: "Security", what: `${h.name} header missing` });
  if (!content) issues.push({ severity: "high", area: "Content", what: "Could not read website content from Sanity" });
  for (const p of audit?.problems.filter((x) => x.severity !== "low") ?? []) issues.push({ severity: p.severity, area: "Content", what: `${p.what}: ${p.item}` });
  for (const w of gh.workflows) if (w.last.status === "completed" && w.last.conclusion !== "success") issues.push({ severity: w.name.includes("backup") ? "high" : "medium", area: "Builds and backups", what: `${w.name}: last run ${w.last.conclusion}` });
  for (const u of uptime) if (u.last && !u.last.ok) issues.push({ severity: "high", area: "Uptime", what: `${u.target} is failing right now` });
  const stuck = outbox.filter((o) => ["failed", "conflict", "processing"].includes(o.state)).reduce((n, o) => n + o.count, 0);
  if (stuck) issues.push({ severity: "medium", area: "Notion sync", what: `${stuck} update${stuck === 1 ? "" : "s"} failed or need review` });
  if (scheduler?.state === "running" && now - Date.parse(scheduler.started_at) > 15 * 60_000) issues.push({ severity: "medium", area: "Notion sync", what: "Scheduled sync has been running for over 15 minutes" });
  if (!indexable) issues.push({ severity: "low", area: "Search", what: "Search engines are told not to list the site (turn on in Website → Search & sharing at launch)" });

  const score = Math.max(0, 100 - issues.reduce((n, i) => n + (i.severity === "high" ? 15 : i.severity === "medium" ? 5 : 1), 0));
  return json({
    checkedAt: new Date(now).toISOString(),
    site: base,
    score,
    issues: issues.sort((a, b) => ({ high: 0, medium: 1, low: 2 })[a.severity] - ({ high: 0, medium: 1, low: 2 })[b.severity]),
    build,
    probes,
    security: home,
    seo: {
      indexable,
      robots: robots?.ok ? "present" : "missing",
      sitemap: probes.find((p) => p.path === "/sitemap.xml")?.ok ?? false,
      pagesWithIssues: pages.filter((p) => p.issues.length).length,
      totalBytes: pages.reduce((n, p) => n + p.bytes, 0),
      avgMs: pages.length ? Math.round(pages.reduce((n, p) => n + p.ms, 0) / pages.length) : 0,
    },
    uptime,
    uptimeRecording: checks.length > 0,
    content: content ? { counts: content.counts, recent: content.recent, ...audit } : null,
    github: gh,
    sync: { outbox, scheduler, inboundPending: inbound?.n ?? 0 },
    usage: {
      forms: forms,
      spaces: spaces,
      ask: { day: ask?.day ?? 0, week: ask?.week ?? 0 },
      signins: { week: signins?.n ?? 0, people: signins?.people ?? 0 },
      activity,
    },
  });
});

export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request, 200);
  if (body.action !== "links") throw new HttpError(400, "Unknown action.");
  if (await overLimit(env.DB, `site-links:${data.member.id}`, 600, 3)) throw new HttpError(429, "Link checks are limited to 3 every 10 minutes.");
  const content = await publicQuery<Content>(env, CONTENT_QUERY).catch(() => null);
  if (!content) throw new HttpError(502, "Could not read website content from Sanity.");
  const links = collectLinks(content, 60);
  const results = await checkLinks(links);
  return json({ checked: results.length, broken: results.filter((r) => !r.ok).length, results });
});
