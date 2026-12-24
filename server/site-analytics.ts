/**
 * First-party, cookie-less visit and click counts for the public website.
 * What is stored: day, page path, referring site (host only), device type, country, and counts.
 * Unique visitors: a hash of (secret salt, day, network address, browser) that changes daily, so a
 * person can't be followed across days, kept 35 days. Never stores IP addresses or full referrer URLs.
 */
import type { D1Database } from "./types.ts";

export const CLICK_KINDS = ["outbound", "register", "email", "phone", "download", "cta", "social"] as const;
export type ClickKind = (typeof CLICK_KINDS)[number];

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora|pinterest|whatsapp|telegram|discord|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|node-fetch|axios|GSA-site-health|GSA-uptime/i;
export const isBot = (ua: string) => !ua || BOT.test(ua);

export function device(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android.*mobile|blackberry|opera mini|iemobile/i.test(ua)) return "mobile";
  return "desktop";
}

/** A page path the public site really has: starts with "/", no query, not the portal or API, short. */
export function cleanPath(p: unknown): string | null {
  if (typeof p !== "string") return null;
  const path = p.split(/[?#]/)[0].slice(0, 160);
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (/^\/(portal|api)(\/|$)/.test(path)) return null;
  if (/[^\w\-./~%]/.test(path)) return null;
  return path === "/" ? "/" : path.endsWith("/") || /\.[a-z0-9]+$/i.test(path) ? path : `${path}/`;
}

/** Referring site, host only ("instagram.com"); empty for direct visits and our own pages. */
export function referrerHost(r: unknown, ownHost: string): string {
  if (typeof r !== "string" || !r) return "";
  try {
    const u = new URL(r);
    if (!/^https?:$/.test(u.protocol)) return "";
    const host = u.hostname.toLowerCase().replace(/^www\.|^m\.|^l\.|^lm\./, "");
    if (host === ownHost.toLowerCase().replace(/^www\./, "") || host.endsWith(".drexelgsa.pages.dev")) return "";
    return host.slice(0, 80);
  } catch {
    return "";
  }
}

/** Groups common referrers so "l.instagram.com" and "instagram.com" read the same. */
export function referrerName(host: string): string {
  if (!host) return "Direct or unknown";
  const names: [RegExp, string][] = [
    [/(^|\.)instagram\.com$/, "Instagram"], [/(^|\.)linkedin\.com$|lnkd\.in$/, "LinkedIn"], [/(^|\.)facebook\.com$|fb\.me$/, "Facebook"],
    [/(^|\.)google\./, "Google"], [/(^|\.)bing\.com$/, "Bing"], [/duckduckgo\.com$/, "DuckDuckGo"], [/(^|\.)drexel\.edu$/, "drexel.edu"],
    [/(^|\.)campuslabs\.com$|dragonlink/, "DragonLink"], [/(^|\.)notion\.(so|site)$/, "Notion"], [/(^|\.)outlook\.|office\.com$|safelinks/, "Email (Outlook)"],
    [/mail\.google\.com$/, "Email (Gmail)"], [/t\.co$|(^|\.)x\.com$|twitter\.com$/, "X / Twitter"], [/linktr\.ee$/, "Linktree"], [/chatgpt\.com|openai\.com|claude\.ai|perplexity/, "AI assistants"],
  ];
  return names.find(([re]) => re.test(host))?.[1] ?? host;
}

export function cleanClick(body: Record<string, unknown>, ownHost: string): { kind: ClickKind; target: string; label: string } | null {
  const kind = CLICK_KINDS.find((k) => k === body.k);
  if (!kind || typeof body.h !== "string") return null;
  let target = body.h.slice(0, 300);
  if (kind === "email") target = "mailto:" + (target.replace(/^mailto:/i, "").split("?")[0].toLowerCase().endsWith("@drexel.edu") ? target.replace(/^mailto:/i, "").split("?")[0].toLowerCase() : "address");
  else if (kind === "phone") target = "tel";
  else {
    try {
      const u = new URL(target, `https://${ownHost}`);
      if (!/^https?:$/.test(u.protocol)) return null;
      // Keep host + path, drop query strings (they can carry personal data or tracking ids).
      target = u.host === ownHost ? u.pathname : `${u.host}${u.pathname}`.replace(/\/$/, "");
    } catch {
      return null;
    }
  }
  const label = typeof body.l === "string" ? body.l.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  return { kind, target: target.slice(0, 200), label };
}

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
}

export const visitorHash = (salt: string, day: string, ip: string, ua: string) => sha256(`${salt}|visitor|${day}|${ip}|${ua}`);

export async function recordView(db: D1Database, v: { day: string; path: string; referrer: string; device: string; country: string; hash: string }) {
  await db.batch([
    db.prepare("INSERT INTO site_views (day, path, referrer, device, country, views) VALUES (?1, ?2, ?3, ?4, ?5, 1) ON CONFLICT (day, path, referrer, device, country) DO UPDATE SET views = views + 1")
      .bind(v.day, v.path, v.referrer, v.device, v.country),
    db.prepare("INSERT INTO site_visitors (day, hash) VALUES (?1, ?2) ON CONFLICT (day, hash) DO UPDATE SET pages = pages + 1").bind(v.day, v.hash),
  ]);
}

export async function recordClick(db: D1Database, c: { day: string; path: string; kind: string; target: string; label: string }) {
  await db.prepare("INSERT INTO site_clicks (day, path, kind, target, label, clicks) VALUES (?1, ?2, ?3, ?4, ?5, 1) ON CONFLICT (day, path, kind, target) DO UPDATE SET clicks = clicks + 1, label = CASE WHEN ?5 <> '' THEN ?5 ELSE label END")
    .bind(c.day, c.path, c.kind, c.target, c.label).run();
}

/** Keeps daily totals for 13 months and the daily visitor hashes for 35 days. */
export async function pruneAnalytics(db: D1Database, now = new Date()) {
  const keep = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
  await db.batch([
    db.prepare("DELETE FROM site_visitors WHERE day < ?1").bind(keep(35)),
    db.prepare("DELETE FROM site_views WHERE day < ?1").bind(keep(400)),
    db.prepare("DELETE FROM site_clicks WHERE day < ?1").bind(keep(400)),
  ]);
}

export const easternDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d);

/** Fills in missing days so charts show zero instead of skipping. */
export function dailySeries(rows: { day: string; views: number; visitors: number }[], days: number, today: string) {
  const by = new Map(rows.map((r) => [r.day, r]));
  const end = Date.parse(`${today}T12:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    const r = by.get(day);
    return { day, views: r?.views ?? 0, visitors: r?.visitors ?? 0 };
  });
}
