/**
 * GET /api/portal/observability/traffic?days=7|30|90 : visits and clicks on the public site (admins only).
 * Totals only: pages, referring sites, devices, countries and clicked links. No personal data.
 */
import { json, portal, requireAdmin } from "../../../../server/http.ts";
import { dailySeries, easternDay, referrerName } from "../../../../server/site-analytics.ts";

const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
const countryName = (c: string) => { try { return c ? (COUNTRY.of(c) ?? c) : "Unknown"; } catch { return c || "Unknown"; } };

export const onRequestGet = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const asked = Number(new URL(request.url).searchParams.get("days"));
  const days = [7, 30, 90, 365].includes(asked) ? asked : 30;
  const today = easternDay();
  const from = new Date(Date.parse(`${today}T12:00:00Z`) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const prevFrom = new Date(Date.parse(`${from}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
  const db = env.DB;
  const all = <T>(sql: string, ...a: unknown[]) => db.prepare(sql).bind(...a).all<T>().then((r) => r.results).catch(() => [] as T[]);
  const first = <T>(sql: string, ...a: unknown[]) => db.prepare(sql).bind(...a).first<T>().catch(() => null);

  const [daily, visitorsDaily, totals, prev, pages, refs, devices, countries, clicks, clickKinds, clickDaily, live] = await Promise.all([
    all<{ day: string; views: number }>("SELECT day, SUM(views) AS views FROM site_views WHERE day >= ?1 GROUP BY day", from),
    all<{ day: string; visitors: number }>("SELECT day, COUNT(*) AS visitors FROM site_visitors WHERE day >= ?1 GROUP BY day", from),
    first<{ views: number; visitors: number; bounce: number }>(
      "SELECT (SELECT COALESCE(SUM(views),0) FROM site_views WHERE day >= ?1) AS views, (SELECT COUNT(*) FROM site_visitors WHERE day >= ?1) AS visitors, (SELECT COUNT(*) FROM site_visitors WHERE day >= ?1 AND pages = 1) AS bounce", from),
    first<{ views: number; visitors: number }>(
      "SELECT (SELECT COALESCE(SUM(views),0) FROM site_views WHERE day >= ?1 AND day < ?2) AS views, (SELECT COUNT(*) FROM site_visitors WHERE day >= ?1 AND day < ?2) AS visitors", prevFrom, from),
    all<{ path: string; views: number }>("SELECT path, SUM(views) AS views FROM site_views WHERE day >= ?1 GROUP BY path ORDER BY views DESC LIMIT 15", from),
    all<{ referrer: string; views: number }>("SELECT referrer, SUM(views) AS views FROM site_views WHERE day >= ?1 GROUP BY referrer ORDER BY views DESC LIMIT 40", from),
    all<{ device: string; views: number }>("SELECT device, SUM(views) AS views FROM site_views WHERE day >= ?1 GROUP BY device ORDER BY views DESC", from),
    all<{ country: string; views: number }>("SELECT country, SUM(views) AS views FROM site_views WHERE day >= ?1 GROUP BY country ORDER BY views DESC LIMIT 10", from),
    all<{ kind: string; target: string; label: string; clicks: number; pages: string }>(
      "SELECT kind, target, MAX(label) AS label, SUM(clicks) AS clicks, GROUP_CONCAT(DISTINCT path) AS pages FROM site_clicks WHERE day >= ?1 GROUP BY kind, target ORDER BY clicks DESC LIMIT 25", from),
    all<{ kind: string; clicks: number }>("SELECT kind, SUM(clicks) AS clicks FROM site_clicks WHERE day >= ?1 GROUP BY kind ORDER BY clicks DESC", from),
    all<{ day: string; clicks: number }>("SELECT day, SUM(clicks) AS clicks FROM site_clicks WHERE day >= ?1 GROUP BY day", from),
    first<{ visitors: number; views: number }>("SELECT (SELECT COUNT(*) FROM site_visitors WHERE day = ?1) AS visitors, (SELECT COALESCE(SUM(views),0) FROM site_views WHERE day = ?1) AS views", today),
  ]);

  const vByDay = new Map(visitorsDaily.map((v) => [v.day, v.visitors]));
  const series = dailySeries(daily.map((d) => ({ day: d.day, views: d.views, visitors: vByDay.get(d.day) ?? 0 })), days, today);
  const cByDay = new Map(clickDaily.map((c) => [c.day, c.clicks]));
  const grouped = new Map<string, number>();
  for (const r of refs) grouped.set(referrerName(r.referrer), (grouped.get(referrerName(r.referrer)) ?? 0) + r.views);
  const totalClicks = clickKinds.reduce((n, c) => n + c.clicks, 0);
  return json({
    days,
    from,
    today: { visitors: live?.visitors ?? 0, views: live?.views ?? 0 },
    totals: {
      visitors: totals?.visitors ?? 0,
      views: totals?.views ?? 0,
      clicks: totalClicks,
      viewsPerVisitor: totals?.visitors ? Math.round(((totals.views ?? 0) / totals.visitors) * 10) / 10 : 0,
      bounceRate: totals?.visitors ? (totals.bounce ?? 0) / totals.visitors : null,
      clickRate: totals?.views ? totalClicks / totals.views : null,
    },
    previous: { visitors: prev?.visitors ?? 0, views: prev?.views ?? 0 },
    series: series.map((s) => ({ ...s, clicks: cByDay.get(s.day) ?? 0 })),
    pages,
    referrers: [...grouped].map(([name, views]) => ({ name, views })).sort((a, b) => b.views - a.views).slice(0, 12),
    devices,
    countries: countries.map((c) => ({ name: countryName(c.country), views: c.views })),
    clicks: clicks.map((c) => ({ ...c, pages: (c.pages ?? "").split(",").slice(0, 3) })),
    clickKinds,
  });
});
