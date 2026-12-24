/**
 * POST /api/hit : privacy-friendly page view or click from the public site (navigator.sendBeacon).
 * Body (JSON, sent as text/plain): { t: "view", p, r } or { t: "click", p, k, h, l }.
 * Ignores bots, the portal, Do Not Track / Global Privacy Control, and other websites.
 * Always answers 204 so it never shows errors to visitors.
 */
import { clientKey, overLimit } from "../../server/guard.ts";
import { cleanClick, cleanPath, device, easternDay, isBot, recordClick, recordView, referrerHost, visitorHash } from "../../server/site-analytics.ts";
import type { Context, Env } from "../../server/types.ts";

const done = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });

export async function onRequestPost({ request, env }: Context<Env>): Promise<Response> {
  try {
    if (!env.DB || env.ANALYTICS_ENABLED === "false") return done();
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    if (origin && new URL(origin).host !== url.host) return done();
    if (request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1") return done();
    const ua = request.headers.get("user-agent") ?? "";
    if (isBot(ua)) return done();
    const len = Number(request.headers.get("content-length") ?? "0");
    if (len > 2000) return done();
    const body = JSON.parse((await request.text()).slice(0, 2000) || "{}") as Record<string, unknown>;
    const path = cleanPath(body.p);
    if (!path) return done();
    if (await overLimit(env.DB, await clientKey(request, env, "hit"), 3600, 600)) return done();
    const day = easternDay();
    if (body.t === "view") {
      const ip = request.headers.get("cf-connecting-ip") ?? "";
      const country = ((request as Request & { cf?: { country?: string } }).cf?.country ?? request.headers.get("cf-ipcountry") ?? "").slice(0, 2).toUpperCase().replace(/[^A-Z]/g, "");
      await recordView(env.DB, {
        day,
        path,
        referrer: referrerHost(body.r, url.host),
        device: device(ua),
        country,
        hash: await visitorHash(env.ANALYTICS_SALT ?? env.RATE_SALT ?? "drexel-gsa", day, ip, ua),
      });
    } else if (body.t === "click") {
      const c = cleanClick(body, url.host);
      if (c) await recordClick(env.DB, { day, path, ...c });
    }
  } catch {
    /* never surface analytics problems to visitors */
  }
  return done();
}

export function onRequestGet(): Response {
  return new Response(null, { status: 405 });
}
