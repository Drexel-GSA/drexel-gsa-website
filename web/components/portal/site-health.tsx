"use client";

import { useState, type ReactNode } from "react";
import { api } from "./api";
import { Button, Notice, Panel, td, th, useAction, useLoad } from "./ui";

type Sev = "high" | "medium" | "low";
type Probe = { path: string; label: string; kind: string; status: number; ok: boolean; ms: number; bytes: number; error?: string; issues: string[]; meta?: { title: string | null; description: string | null; ogImage: string | null; noindex: boolean } };
type Uptime = { target: string; checks: number; availability: number | null; week: number | null; p50: number; p95: number; last: { at: string; ok: number; status: number; ms: number } | null; incidents: { from: string; to: string; checks: number; status: number }[]; spark: { hour: string; total: number; ok: number; ms: number }[] };
type Workflow = { name: string; last: { status: string; conclusion: string | null; at: string; url: string; sha: string | null }; recentFailures: number; recent: number };
type Data = {
  checkedAt: string;
  site: string;
  score: number;
  issues: { severity: Sev; area: string; what: string }[];
  build: { commit: string | null; branch: string | null; builtAt: string | null };
  probes: Probe[];
  security: { name: string; ok: boolean; value: string | null; why: string }[];
  seo: { indexable: boolean; robots: string; sitemap: boolean; pagesWithIssues: number; totalBytes: number; avgMs: number };
  uptime: Uptime[];
  uptimeRecording: boolean;
  content: null | {
    counts: Record<string, number>;
    recent: { _type: string; title: string; updatedAt: string }[];
    upcoming: number; next30: number; past: number; photos: number;
    nextEvent: { title: string | null; startsAt: string | null; slug: string | null } | null;
    lastEvent: string | null;
    problems: { severity: Sev; what: string; item: string; slug?: string | null }[];
  };
  github: { state: "ok" | "private" | "limited" | "unreachable"; workflows: Workflow[] };
  sync: { outbox: { target: string; state: string; count: number }[]; scheduler: { state: string; started_at: string; finished_at: string | null; detail: string | null } | null; inboundPending: number };
  usage: { forms: { kind: string; status: string; n: number }[]; spaces: { kind: string; status: string; n: number }[]; ask: { day: number; week: number }; signins: { week: number; people: number }; activity: { action: string; n: number }[] };
};
type Traffic = {
  days: number;
  today: { visitors: number; views: number };
  totals: { visitors: number; views: number; clicks: number; viewsPerVisitor: number; bounceRate: number | null; clickRate: number | null };
  previous: { visitors: number; views: number };
  series: { day: string; views: number; visitors: number; clicks: number }[];
  pages: { path: string; views: number }[];
  referrers: { name: string; views: number }[];
  devices: { device: string; views: number }[];
  countries: { name: string; views: number }[];
  clicks: { kind: string; target: string; label: string; clicks: number; pages: string[] }[];
  clickKinds: { kind: string; clicks: number }[];
};
type LinkResult = { checked: number; broken: number; results: { url: string; where: string; status: number; ok: boolean; note?: string }[] };

const when = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "—");
const ago = (iso: string | null | undefined, now: string) => {
  if (!iso) return "never";
  const m = Math.round((Date.parse(now) - Date.parse(iso)) / 60_000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
const pct = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(v >= 0.999 ? 2 : 1)}%`);
const kb = (b: number) => (b > 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.round(b / 1000)} KB`);
const SEV: Record<Sev, string> = { high: "bg-red-100 text-red-800", medium: "bg-amber-100 text-amber-900", low: "bg-slate-100 text-slate-700" };
const dot = (ok: boolean | null) => <span aria-hidden className={`inline-block size-2.5 rounded-full ${ok == null ? "bg-slate-300" : ok ? "bg-green-500" : "bg-red-500"}`} />;

function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "warn" | "bad" }) {
  const color = tone === "bad" ? "text-red-700" : tone === "warn" ? "text-amber-700" : "text-drexel-navy";
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5">
      <p className="text-sm font-semibold text-slate-600">{label}</p>
      <p className={`mt-1 text-3xl font-semibold ${color}`}>{value}</p>
      {sub && <p className="mt-1 text-sm text-slate-600">{sub}</p>}
    </div>
  );
}

/** 24 hourly bars: height = average response time, red = any failed check that hour. */
function Spark({ data }: { data: Uptime["spark"] }) {
  const max = Math.max(300, ...data.map((d) => d.ms));
  return (
    <svg viewBox={`0 0 ${data.length * 6} 40`} className="h-10 w-full" role="img" aria-label="Response time over the last 24 hours">
      {data.map((d, i) => {
        const h = d.total ? Math.max(3, (d.ms / max) * 38) : 2;
        const fill = !d.total ? "#e2e8f0" : d.ok < d.total ? "#dc2626" : "#07294e";
        return <rect key={d.hour} x={i * 6 + 0.5} y={40 - h} width={5} height={h} rx={1} fill={fill}><title>{`${when(d.hour)}: ${d.total ? `${d.ok}/${d.total} ok, ${d.ms} ms` : "no data"}`}</title></rect>;
      })}
    </svg>
  );
}

const KIND: Record<string, string> = { register: "Registration", outbound: "Other site", social: "Social", email: "Email", phone: "Phone", download: "Download", cta: "Button" };
const change = (now: number, before: number) => {
  if (!before) return now ? "new" : "";
  const d = Math.round(((now - before) / before) * 100);
  return `${d >= 0 ? "▲" : "▼"} ${Math.abs(d)}% vs previous`;
};

function Bars({ rows, total }: { rows: { name: ReactNode; value: number; key: string }[]; total: number }) {
  if (!rows.length) return <p className="text-sm text-slate-500">No data yet.</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.key} className="relative overflow-hidden rounded-lg bg-slate-50 px-3 py-1.5 text-sm">
          <span aria-hidden className="absolute inset-y-0 left-0 bg-sky-100" style={{ width: `${total ? Math.max(2, (r.value / total) * 100) : 0}%` }} />
          <span className="relative flex justify-between gap-3"><span className="truncate">{r.name}</span><span className="font-semibold tabular-nums">{r.value.toLocaleString()}</span></span>
        </li>
      ))}
    </ul>
  );
}

/** Daily page views (bars) and visitors (line). */
function TrafficChart({ series }: { series: Traffic["series"] }) {
  const w = 720, h = 160, pad = 24;
  const max = Math.max(5, ...series.map((s) => s.views));
  const bw = (w - pad) / series.length;
  const y = (v: number) => h - 18 - (v / max) * (h - 30);
  const line = series.map((s, i) => `${i ? "L" : "M"}${pad + i * bw + bw / 2},${y(s.visitors)}`).join(" ");
  const step = Math.ceil(series.length / 8);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-44 w-full" role="img" aria-label="Daily page views and visitors">
      {[0, 0.5, 1].map((f) => <g key={f}><line x1={pad} x2={w} y1={y(max * f)} y2={y(max * f)} stroke="#e2e8f0" /><text x={0} y={y(max * f) + 4} fontSize="10" fill="#64748b">{Math.round(max * f)}</text></g>)}
      {series.map((s, i) => (
        <g key={s.day}>
          <rect x={pad + i * bw + 1} y={y(s.views)} width={Math.max(1, bw - 2)} height={h - 18 - y(s.views)} rx={1.5} fill="#bae6fd"><title>{`${s.day}: ${s.views} views, ${s.visitors} visits, ${s.clicks} clicks`}</title></rect>
          {i % step === 0 && <text x={pad + i * bw + bw / 2} y={h - 4} fontSize="10" fill="#64748b" textAnchor="middle">{new Date(`${s.day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</text>}
        </g>
      ))}
      <path d={line} fill="none" stroke="#07294e" strokeWidth={2} />
    </svg>
  );
}

function TrafficPanel() {
  const [days, setDays] = useState(30);
  const { data, error } = useLoad(() => api<Traffic>(`/observability/traffic?days=${days}`), String(days));
  return (
    <Panel title="Visitors and clicks" actions={
      <div className="flex gap-1">{[7, 30, 90, 365].map((d) => <Button key={d} variant={days === d ? "primary" : "quiet"} onClick={() => setDays(d)}>{d === 365 ? "1 year" : `${d} days`}</Button>)}</div>
    }>
      {error ? <Notice>{error}</Notice> : !data ? <p className="text-slate-600">Loading…</p> : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Visits" value={data.totals.visitors.toLocaleString()} sub={change(data.totals.visitors, data.previous.visitors) || "a person counts once a day"} />
            <Stat label="Page views" value={data.totals.views.toLocaleString()} sub={change(data.totals.views, data.previous.views) || `${data.totals.viewsPerVisitor} per visit`} />
            <Stat label="Link clicks" value={data.totals.clicks.toLocaleString()} sub={data.totals.clickRate == null ? "—" : `${(data.totals.clickRate * 100).toFixed(1)}% of page views`} />
            <Stat label="Left after one page" value={data.totals.bounceRate == null ? "—" : `${Math.round(data.totals.bounceRate * 100)}%`} sub="share of visits" />
            <Stat label="Today" value={data.today.visitors.toLocaleString()} sub={`visits · ${data.today.views} page views`} />
          </div>
          <TrafficChart series={data.series} />
          <p className="-mt-4 text-xs text-slate-500">Bars: page views. Line: visits.</p>
          <div className="grid gap-6 lg:grid-cols-3">
            <div><h3 className="mb-2 font-semibold text-drexel-navy">Top pages</h3><Bars total={data.totals.views} rows={data.pages.map((p) => ({ key: p.path, name: p.path, value: p.views }))} /></div>
            <div><h3 className="mb-2 font-semibold text-drexel-navy">Where visitors came from</h3><Bars total={data.totals.views} rows={data.referrers.map((r) => ({ key: r.name, name: r.name, value: r.views }))} /></div>
            <div className="space-y-5">
              <div><h3 className="mb-2 font-semibold text-drexel-navy">Devices</h3><Bars total={data.totals.views} rows={data.devices.map((d) => ({ key: d.device, name: d.device ? d.device[0].toUpperCase() + d.device.slice(1) : "Unknown", value: d.views }))} /></div>
              <div><h3 className="mb-2 font-semibold text-drexel-navy">Countries</h3><Bars total={data.totals.views} rows={data.countries.map((c) => ({ key: c.name, name: c.name, value: c.views }))} /></div>
            </div>
          </div>
          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <div>
              <h3 className="mb-2 font-semibold text-drexel-navy">Most clicked links</h3>
              {data.clicks.length === 0 ? <p className="text-sm text-slate-500">No clicks yet.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse">
                    <thead><tr><th className={th}>Link</th><th className={th}>Type</th><th className={th}>Clicked on</th><th className={th}>Clicks</th></tr></thead>
                    <tbody>
                      {data.clicks.map((c) => (
                        <tr key={c.kind + c.target}>
                          <td className={td}><span className="font-semibold">{c.label || c.target}</span>{c.label && <span className="block break-all text-xs text-slate-500">{c.target}</span>}</td>
                          <td className={td}>{KIND[c.kind] ?? c.kind}</td>
                          <td className={td}><span className="text-sm">{c.pages.join(", ")}</span></td>
                          <td className={td}><strong>{c.clicks}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div><h3 className="mb-2 font-semibold text-drexel-navy">Clicks by type</h3><Bars total={data.totals.clicks} rows={data.clickKinds.map((k) => ({ key: k.kind, name: KIND[k.kind] ?? k.kind, value: k.clicks }))} /></div>
          </div>
          <p className="text-xs text-slate-500">No cookies and no addresses are stored. Visits use a code that changes daily, so a person can&apos;t be followed over time. Browsers with Do Not Track or Global Privacy Control aren&apos;t counted, and bots are ignored, so real numbers are a little higher.</p>
        </div>
      )}
    </Panel>
  );
}

export function SiteHealth() {
  const { data, error, reload } = useLoad(() => api<Data>("/observability"));
  const links = useAction();
  const [linkData, setLinkData] = useState<LinkResult | null>(null);
  const [showAllContent, setShowAllContent] = useState(false);
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p className="text-slate-600">Running checks on the public site… (about 10 seconds)</p>;

  const pages = data.probes.filter((p) => p.kind === "page");
  const home = data.uptime.find((u) => u.target === "/");
  const failingProbes = data.probes.filter((p) => !p.ok).length;
  const high = data.issues.filter((i) => i.severity === "high").length;
  const backup = data.github.workflows.find((w) => /backup/i.test(w.name));
  const check = data.github.workflows.find((w) => w.name === "Check");
  const stuck = data.sync.outbox.filter((o) => ["failed", "conflict", "processing"].includes(o.state)).reduce((n, o) => n + o.count, 0);
  const pending = data.sync.outbox.filter((o) => o.state === "pending").reduce((n, o) => n + o.count, 0);
  const content = data.content;
  const problems = content?.problems ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-lg text-slate-700">
          Everything about the public website in one place: is it up, how fast it is, what search engines and sharing previews see, content that needs attention, builds, backups and the Notion sync. Checked {ago(data.checkedAt, data.checkedAt)} against <a className="text-drexel-blue underline" href={data.site} target="_blank" rel="noreferrer">{data.site.replace("https://", "")}</a>.
        </p>
        <Button variant="quiet" onClick={reload}>Run checks again</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Health score" value={`${data.score}/100`} tone={data.score >= 90 ? "good" : data.score >= 70 ? "warn" : "bad"} sub={`${high} serious · ${data.issues.length} total to look at`} />
        <Stat label="Uptime, last 24 h" value={pct(home?.availability ?? null)} tone={home?.availability == null ? undefined : home.availability >= 0.995 ? "good" : home.availability >= 0.98 ? "warn" : "bad"} sub={home?.availability == null ? "Starts recording after the next deploy" : `7 days: ${pct(home.week)} · ${home.checks} checks`} />
        <Stat label="Pages loading" value={`${data.probes.length - failingProbes}/${data.probes.length}`} tone={failingProbes ? "bad" : "good"} sub={`Average ${data.seo.avgMs} ms · ${kb(data.seo.totalBytes)} of HTML`} />
        <Stat label="Live version" value={data.build.commit ?? "—"} sub={data.build.builtAt ? `Built ${ago(data.build.builtAt, data.checkedAt)}` : check ? `Last check ${check.last.sha ?? ""} ${ago(check.last.at, data.checkedAt)}` : "Shows after the next deploy"} />
      </div>

      <TrafficPanel />

      <Panel title={data.issues.length ? `To look at (${data.issues.length})` : "To look at"}>
        {data.issues.length === 0 ? <p className="text-green-800">Nothing needs attention. 🎉</p> : (
          <ul className="divide-y divide-slate-200">
            {data.issues.slice(0, 25).map((i, n) => (
              <li key={n} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${SEV[i.severity]}`}>{i.severity}</span>
                <span className="text-sm font-semibold text-slate-600">{i.area}</span>
                <span>{i.what}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Uptime and speed">
        {!data.uptimeRecording && <p className="mb-4 text-sm text-slate-600">History starts once the workflow Worker is redeployed with this update. It checks these addresses every 5 minutes and keeps 35 days.</p>}
        <div className="grid gap-4 lg:grid-cols-3">
          {data.uptime.map((u) => (
            <div key={u.target} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-drexel-navy">{u.target === "/api/session" ? "Backend (portal API)" : u.target === "/" ? "Home page" : "Events page"}</p>
                <span className="flex items-center gap-2 text-sm">{dot(u.last ? Boolean(u.last.ok) : null)}{u.last ? (u.last.ok ? "Up" : `Down (${u.last.status || "no answer"})`) : "No data"}</span>
              </div>
              <Spark data={u.spark} />
              <p className="mt-1 text-sm text-slate-600">24 h {pct(u.availability)} · 7 d {pct(u.week)} · typical {u.p50 || "—"} ms · slowest 5% {u.p95 || "—"} ms</p>
              {u.incidents.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-red-800">
                  {u.incidents.slice(0, 3).map((x) => <li key={x.from}>Down {when(x.from)} → {x.to === "ongoing" ? "still down" : when(x.to)} ({x.checks} check{x.checks === 1 ? "" : "s"}, {x.status || "no answer"})</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Pages">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse">
            <thead><tr><th className={th}>Page</th><th className={th}>Status</th><th className={th}>Speed</th><th className={th}>Size</th><th className={th}>Notes</th></tr></thead>
            <tbody>
              {data.probes.map((p) => (
                <tr key={p.path}>
                  <td className={td}><a className="font-semibold text-drexel-navy hover:underline" href={data.site + p.path} target="_blank" rel="noreferrer">{p.label}</a><div className="text-xs text-slate-500">{p.path}</div></td>
                  <td className={td}><span className="flex items-center gap-2">{dot(p.ok)}{p.status || p.error}</span></td>
                  <td className={td}><span className={p.ms > 3000 ? "font-semibold text-red-700" : p.ms > 1200 ? "text-amber-700" : ""}>{p.ms} ms</span></td>
                  <td className={td}>{p.bytes ? kb(p.bytes) : "—"}</td>
                  <td className={td}>{p.issues.length ? <ul className="list-disc pl-4 text-sm">{p.issues.map((i) => <li key={i}>{i}</li>)}</ul> : <span className="text-sm text-green-800">Looks good</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Search and sharing">
          <ul className="space-y-2">
            <li className="flex items-start gap-2">{dot(data.seo.indexable)}<span><strong>Search engines:</strong> {data.seo.indexable ? "allowed to list the site" : "told not to list the site yet (turn on in Website → Search & sharing at launch)"}</span></li>
            <li className="flex items-start gap-2">{dot(data.seo.sitemap)}<span><strong>Sitemap:</strong> {data.seo.sitemap ? "published" : "missing"}</span></li>
            <li className="flex items-start gap-2">{dot(data.seo.robots === "present")}<span><strong>robots.txt:</strong> {data.seo.robots}</span></li>
            <li className="flex items-start gap-2">{dot(data.seo.pagesWithIssues === 0)}<span><strong>Page tags:</strong> {data.seo.pagesWithIssues ? `${data.seo.pagesWithIssues} of ${pages.length} pages have something to fix (see Pages)` : "every page has a title, description and share image"}</span></li>
          </ul>
          <p className="mt-4 text-sm text-slate-600">Share previews (Instagram, LinkedIn, iMessage) use each page&apos;s title, description and share image.</p>
        </Panel>

        <Panel title="Security headers">
          <ul className="space-y-2">
            {data.security.map((h) => (
              <li key={h.name} className="flex items-start gap-2">{dot(h.ok)}<span><strong>{h.name}</strong> <span className="text-sm text-slate-600">· {h.why}</span>{h.value && <span className="block break-all font-mono text-xs text-slate-500">{h.value}</span>}</span></li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Website content">
        {!content ? <Notice>Couldn&apos;t read content from Sanity.</Notice> : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Upcoming events" value={content.upcoming} sub={`${content.next30} in the next 30 days`} tone={content.next30 ? "good" : "warn"} />
              <Stat label="Next event" value={<span className="text-xl">{content.nextEvent?.title ?? "None scheduled"}</span>} sub={content.nextEvent ? when(content.nextEvent.startsAt) : "Add one in Website"} />
              <Stat label="Past events" value={content.past} sub={`${content.photos} gallery photos`} />
              <Stat label="Library" value={content.counts.resources + content.counts.organizations} sub={`${content.counts.resources} resources · ${content.counts.organizations} orgs · ${content.counts.documents} documents`} />
            </div>
            <p className="mt-4 text-sm text-slate-600">{content.counts.events} events · {content.counts.posts} posts · {content.counts.images} images · {content.counts.files} files in Sanity.</p>
            <div className="mt-5 grid gap-6 lg:grid-cols-[2fr_1fr]">
              <div>
                <h3 className="font-semibold text-drexel-navy">Needs attention ({problems.length})</h3>
                {problems.length === 0 ? <p className="mt-2 text-green-800">All content looks complete.</p> : (
                  <ul className="mt-2 divide-y divide-slate-200">
                    {(showAllContent ? problems : problems.slice(0, 12)).map((p, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-2 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${SEV[p.severity]}`}>{p.severity}</span>
                        <span>{p.what}:</span>
                        {p.slug ? <a className="font-semibold text-drexel-blue hover:underline" href={`${data.site}/events/${p.slug}/`} target="_blank" rel="noreferrer">{p.item}</a> : <strong>{p.item}</strong>}
                      </li>
                    ))}
                  </ul>
                )}
                {problems.length > 12 && <Button variant="quiet" className="mt-2" onClick={() => setShowAllContent(!showAllContent)}>{showAllContent ? "Show fewer" : `Show all ${problems.length}`}</Button>}
              </div>
              <div>
                <h3 className="font-semibold text-drexel-navy">Recently edited</h3>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {content.recent.map((r, i) => <li key={i}><span className="font-semibold">{r.title}</span> <span className="text-slate-500">· {r._type} · {ago(r.updatedAt, data.checkedAt)}</span></li>)}
                </ul>
              </div>
            </div>
          </>
        )}
      </Panel>

      <Panel title="Links" actions={<Button variant="quiet" disabled={links.busy} onClick={() => links.run(async () => setLinkData(await api<LinkResult>("/observability", { method: "POST", body: { action: "links" } })))}>{links.busy ? "Checking…" : "Check links now"}</Button>}>
        {links.error && <Notice>{links.error}</Notice>}
        {!linkData ? <p className="text-slate-600">Checks registration links on upcoming events, resources, organizations and site settings (up to 60, about 20 seconds).</p> : (
          <>
            <p className={linkData.broken ? "font-semibold text-red-800" : "text-green-800"}>{linkData.broken ? `${linkData.broken} of ${linkData.checked} links look broken.` : `All ${linkData.checked} links work.`}</p>
            <ul className="mt-3 divide-y divide-slate-200">
              {linkData.results.filter((r) => !r.ok || r.note).map((r) => (
                <li key={r.url} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  {dot(r.ok)}<span className="font-semibold">{r.status || r.note}</span><span className="text-slate-600">{r.where}</span>
                  <a className="break-all text-drexel-blue underline" href={r.url} target="_blank" rel="noreferrer">{r.url}</a>
                  {r.note && r.ok && <span className="text-slate-500">({r.note})</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Builds and backups">
          {data.github.state !== "ok" ? (
            <p className="text-slate-600">{data.github.state === "private" ? "The repository is private. Add a read-only GITHUB_STATUS_TOKEN in Cloudflare to show build and backup runs." : data.github.state === "limited" ? "GitHub limits requests without a token from shared Cloudflare servers. Add a read-only GITHUB_STATUS_TOKEN (Actions: read) in Cloudflare Pages settings to always show build and backup runs." : "GitHub didn't answer. Try again in a minute."}</p>
          ) : (
            <ul className="space-y-3">
              {data.github.workflows.map((w) => {
                const ok = w.last.status !== "completed" ? null : w.last.conclusion === "success";
                return (
                  <li key={w.name} className="flex items-start gap-2">
                    {dot(ok)}
                    <span>
                      <a className="font-semibold text-drexel-navy hover:underline" href={w.last.url} target="_blank" rel="noreferrer">{w.name}</a>
                      <span className="block text-sm text-slate-600">{w.last.status === "completed" ? (w.last.conclusion ?? "done") : w.last.status} {ago(w.last.at, data.checkedAt)}{w.last.sha ? ` · ${w.last.sha}` : ""} · {w.recent - w.recentFailures}/{w.recent} recent runs passed</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {backup && Date.parse(data.checkedAt) - Date.parse(backup.last.at) > 36 * 3_600_000 && <Notice>The last backup ran over 36 hours ago.</Notice>}
        </Panel>

        <Panel title="Notion sync">
          <ul className="space-y-2">
            <li className="flex items-start gap-2">{dot(data.sync.scheduler ? data.sync.scheduler.state !== "failed" : null)}<span><strong>Scheduled sync:</strong> {data.sync.scheduler ? `${data.sync.scheduler.state}, ${ago(data.sync.scheduler.finished_at ?? data.sync.scheduler.started_at, data.checkedAt)}` : "not set up"}</span></li>
            <li className="flex items-start gap-2">{dot(stuck === 0)}<span><strong>Queue:</strong> {pending} waiting · {stuck} failed or need review</span></li>
            <li className="flex items-start gap-2">{dot(data.sync.inboundPending === 0)}<span><strong>Changes from Notion waiting for approval:</strong> {data.sync.inboundPending}</span></li>
          </ul>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 text-sm text-slate-600">
            {data.sync.outbox.map((o) => <li key={o.target + o.state}>{o.target.replace("notion_", "").replace("_", " ")}: {o.count} {o.state}</li>)}
          </ul>
        </Panel>
      </div>

      <Panel title="Usage">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Ask GSA questions" value={data.usage.ask.day} sub={`today · ${data.usage.ask.week} this week`} />
          <Stat label="Public form requests" value={[...data.usage.forms, ...data.usage.spaces].reduce((n, f) => n + f.n, 0)} sub="last 30 days (co-sponsor, feedback, lounge, equipment)" />
          <Stat label="Board sign-ins" value={data.usage.signins.week} sub={`${data.usage.signins.people} people this week`} />
          <Stat label="Portal actions" value={data.usage.activity.reduce((n, a) => n + a.n, 0)} sub="last 24 hours" />
        </div>
        {data.usage.activity.length > 0 && <p className="mt-4 text-sm text-slate-600">Most common today: {data.usage.activity.slice(0, 6).map((a) => `${a.action.replace(/_/g, " ")} (${a.n})`).join(", ")}</p>}
        <p className="mt-2 text-xs text-slate-500">Counts only. Website visits and clicks are in &ldquo;Visitors and clicks&rdquo; above.</p>
      </Panel>
    </div>
  );
}
