/**
 * Guards every /api/portal/* route: a verified sign-in (Cloudflare Access, password session or localhost dev),
 * an active entry on the board roster, and same-origin JSON for anything that changes data.
 */
import { identify, resolveMember } from "../../../server/auth.ts";
import { assertSameOrigin, errorResponse, HttpError, json } from "../../../server/http.ts";
import type { Context, Env, PortalData } from "../../../server/types.ts";

export async function onRequest(ctx: Context<Env, Partial<PortalData>>): Promise<Response> {
  try {
    const { request, env } = ctx;
    if (!env.DB) return json({ error: "The portal database isn't connected yet (missing D1 binding DB)." }, 503);

    const identity = await identify(request, env);
    if (!identity) return json({ error: "Please sign in.", signIn: true }, 401);

    const member = await resolveMember(env.DB, env, identity.email);
    if (!member) {
      throw new HttpError(403, `${identity.email} isn't on the GSA board roster. Ask a portal admin to add you.`);
    }

    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) assertSameOrigin(request);

    // Record first observed authenticated visit after the optional pilot is enabled.
    if (env.ADVANCED_PORTAL_ENABLED === "true") {
      await env.DB.prepare("UPDATE members SET first_seen_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1 AND first_seen_at IS NULL").bind(member.id).run();
    }
    ctx.data.identity = identity;
    ctx.data.member = member;
    return await ctx.next();
  } catch (err) {
    return errorResponse(err);
  }
}

