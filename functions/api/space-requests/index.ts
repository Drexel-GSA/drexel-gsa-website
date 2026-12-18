/**
 * POST /api/space-requests : the public form for other student orgs to book the GSA Lounge or borrow equipment.
 * Same protection as the co-sponsorship form: Turnstile, a honeypot and a per-network limit.
 * Times are typed in Philadelphia time ("2027-01-15T17:00"). Student Life approves in the portal.
 */
import { audit, clientKey, overLimit, verifyTurnstile } from "../../../server/guard.ts";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "../../../server/http.ts";
import { easternToIso, LOUNGE_MAX_HOURS, ORG_LOAN_MAX_DAYS, ORG_REQUEST_LEAD_DAYS, parseItems } from "../../../server/inventory.ts";
import { notifyWhere } from "../../../server/notify.ts";
import type { Context, Env } from "../../../server/types.ts";
import { email, int, oneOf, str } from "../../../server/validate.ts";

export async function onRequestPost({ request, env }: Context<Env>): Promise<Response> {
  try {
    if (!env.DB) return json({ error: "This form isn't switched on yet. Please email dsogsa@drexel.edu." }, 503);
    assertSameOrigin(request);
    const body = await readJson(request, 6_000);
    if (typeof body.website === "string" && body.website.trim()) return json({ ok: true, reference: null }, 202);
    if (await overLimit(env.DB, await clientKey(request, env, "space-requests"), 3600, 5)) throw new HttpError(429, "Too many requests from your network. Please try again in an hour.");
    await verifyTurnstile(request, env, body.turnstile_token);

    const kind = oneOf(body, "kind", ["lounge", "equipment"] as const, true)!;
    const contactEmail = email(body, "contact_email", true)!;
    if (!/@(drexel\.edu|dragons\.drexel\.edu)$/i.test(contactEmail)) throw new HttpError(400, "Please use your Drexel email address.");
    const start = easternToIso(String(body.starts_at ?? ""));
    const end = easternToIso(String(body.ends_at ?? ""));
    if (!start || !end) throw new HttpError(400, "Pick the start and end date and time.");
    if (Date.parse(end) <= Date.parse(start)) throw new HttpError(400, "The end must be after the start.");
    if (Date.parse(start) < Date.now() + ORG_REQUEST_LEAD_DAYS * 86_400_000) throw new HttpError(400, `Please ask at least ${ORG_REQUEST_LEAD_DAYS} days ahead.`);
    if (Date.parse(start) > Date.now() + 180 * 86_400_000) throw new HttpError(400, "Requests open up to six months ahead.");
    const hours = (Date.parse(end) - Date.parse(start)) / 3_600_000;
    if (kind === "lounge" && hours > LOUNGE_MAX_HOURS) throw new HttpError(400, `The lounge can be booked for ${LOUNGE_MAX_HOURS} hours at most.`);
    if (kind === "equipment" && hours > ORG_LOAN_MAX_DAYS * 24) throw new HttpError(400, `Equipment can be borrowed for ${ORG_LOAN_MAX_DAYS} days at most.`);

    let items: { item_id: number; qty: number }[] = [];
    if (kind === "equipment") {
      items = parseItems(body.items);
      if (!items.length) throw new HttpError(400, "Pick at least one item.");
      const known = await env.DB.prepare(`SELECT id FROM inventory_items WHERE kind = 'equipment' AND condition <> 'retired' AND id IN (${items.map(() => "?").join(",")})`).bind(...items.map((i) => i.item_id)).all<{ id: number }>();
      if (known.results.length !== items.length) throw new HttpError(400, "One of those items isn't available to borrow.");
    }

    const orgName = str(body, "org_name", { max: 150, required: true })!;
    const r = await env.DB.prepare(
      "INSERT INTO org_requests (kind, org_name, contact_name, contact_email, starts_at, ends_at, attendance, items, purpose) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING id",
    ).bind(kind, orgName, str(body, "contact_name", { max: 100, required: true }), contactEmail, start, end, int(body, "attendance", { min: 1, max: 500 }), items.length ? JSON.stringify(items) : null, str(body, "purpose", { max: 2000, min: 10, required: true })).first<{ id: number }>();
    const id = r!.id;
    await env.DB.batch([
      audit(env.DB, "public form", "submit", "org_request", id, { kind }),
      notifyWhere(env.DB, "department = 'Student Life' OR role = 'admin'", [], "public form", { kind: "org_request", title: kind === "lounge" ? `Lounge request: ${orgName}` : `Equipment request: ${orgName}`, body: "A student org sent a request. Review it in Inventory → Requests.", section: "inventory" }),
    ]);
    return json({ ok: true, reference: `SR-${String(id).padStart(4, "0")}` }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}

export function onRequestGet(): Response {
  return json({ error: "Use POST." }, 405);
}
