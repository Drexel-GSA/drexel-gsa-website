/**
 * POST /api/requests : the public co-sponsorship and feedback form.
 * Protected by Cloudflare Turnstile, a honeypot field and a per-IP limit (stored as a salted hash).
 * Stores only what the form asks for; the board triages it in the portal.
 */
import { audit, clientKey, overLimit, verifyTurnstile } from "../../server/guard.ts";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "../../server/http.ts";
import { easternToday, parsePublicRequest } from "../../server/requests.ts";
import type { Context, Env } from "../../server/types.ts";

const LIMIT = { windowSeconds: 3600, max: 5 };

export async function onRequestPost({ request, env }: Context<Env>): Promise<Response> {
  try {
    if (!env.DB) return json({ error: "This form isn't switched on yet. Please email dsogsa@drexel.edu." }, 503);
    assertSameOrigin(request);
    const body = await readJson(request, 12_000);

    // Bots fill every field; people never see this one.
    if (typeof body.website === "string" && body.website.trim()) return json({ ok: true, reference: null }, 202);

    if (await overLimit(env.DB, await clientKey(request, env, "requests"), LIMIT.windowSeconds, LIMIT.max)) {
      throw new HttpError(429, "Too many submissions from your network. Please try again in an hour.");
    }
    await verifyTurnstile(request, env, body.turnstile_token);

    const r = parsePublicRequest(body, easternToday());
    const [created] = await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO requests (kind, org_name, contact_name, contact_email, event_title, event_date, expected_attendance, " +
          "funding_requested_cents, details) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING id",
      ).bind(
        r.kind,
        r.org_name,
        r.contact_name,
        r.contact_email,
        r.event_title,
        r.event_date,
        r.expected_attendance,
        r.funding_requested_cents,
        r.details,
      ),
      audit(env.DB, "public form", "submit", "request", null, { kind: r.kind }),
    ]);
    const id = (created.results[0] as { id: number }).id;
    return json({ ok: true, reference: `GSA-${String(id).padStart(5, "0")}` }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}

export function onRequestGet(): Response {
  return json({ error: "Use POST." }, 405);
}

