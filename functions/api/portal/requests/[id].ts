import { requireAction } from "../../../../server/action-guard.ts";
import { audit } from "../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { REQUEST_STATUSES } from "../../../../server/requests.ts";
import { cents, email, oneOf, str } from "../../../../server/validate.ts";

type Row = Record<string, unknown> & { id: number; status: string; owner_email: string | null; decision_note: string | null; funding_approved_cents: number | null };

async function load(env: { DB: import("../../../../server/types.ts").D1Database }, id: number) {
  const row = await env.DB.prepare("SELECT * FROM requests WHERE id = ?1").bind(id).first<Row>();
  if (!row) throw new HttpError(404, "Not found.");
  return row;
}

/** GET /api/portal/requests/:id : one request and its history. */
export const onRequestGet = portal(async (ctx) => {
  const id = idParam(ctx);
  const request = await load(ctx.env, id);
  const { results: history } = await ctx.env.DB.prepare(
    "SELECT at, actor_email, action, detail FROM audit_log WHERE entity = 'request' AND entity_id = ?1 ORDER BY id",
  )
    .bind(id)
    .all();
  return json({ request, history });
});

/** PATCH /api/portal/requests/:id : { status?, owner_email?, decision_note?, funding_approved? } */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const id = idParam(ctx);
  const current = await load(env, id);
  const body = await readJson(request);
  const next = {
    status: oneOf(body, "status", REQUEST_STATUSES) ?? current.status,
    owner_email: "owner_email" in body ? email(body, "owner_email") : current.owner_email,
    decision_note: "decision_note" in body ? str(body, "decision_note", { max: 2000 }) : current.decision_note,
    funding_approved_cents: "funding_approved" in body ? cents(body, "funding_approved", 50_000) : current.funding_approved_cents,
  };
  if ((next.status === "approved" || next.status === "declined") && !next.decision_note) {
    throw new HttpError(400, "Add a decision note when approving or declining, so the board has a record of why.");
  }
  if ((next.status !== current.status && ([next.status,current.status].some(v=>["approved","declined","done"].includes(v)))) || next.funding_approved_cents !== current.funding_approved_cents || next.decision_note !== current.decision_note) requireAction(data,"requests","approve");
  const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => current[k] !== v));
  if (!Object.keys(changed).length) return json({ request: current });

  const [updated] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE requests SET status = ?1, owner_email = ?2, decision_note = ?3, funding_approved_cents = ?4, " +
        "updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?5 RETURNING *",
    ).bind(next.status, next.owner_email, next.decision_note, next.funding_approved_cents, id),
    audit(env.DB, data.member.email, "update", "request", id, changed),
  ]);
  return json({ request: updated.results[0] });
});

/**
 * DELETE /api/portal/requests/:id (admin): removes the submitter's personal details once a request
 * is closed (retention). The row, its decision and history stay for the board's records.
 */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  requireAdmin(data.member);
  const id = idParam(ctx);
  const current = await load(env, id);
  if (!["approved", "declined", "done"].includes(current.status)) {
    throw new HttpError(409, "Close the request (approved, declined or done) before removing personal details.");
  }
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE requests SET contact_name = NULL, contact_email = NULL, details = '[removed]', " +
        "updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1",
    ).bind(id),
    audit(env.DB, data.member.email, "redact", "request", id),
  ]);
  return json({ ok: true });
});

