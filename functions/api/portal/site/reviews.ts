/**
 * GET   /api/portal/site/reviews : drafts waiting for a publisher.
 * PATCH /api/portal/site/reviews : { id, note } a publisher sends a draft back with a note.
 */
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { canPublish } from "../../../../server/sanity.ts";
import { notifyEmail } from "../../../../server/notify.ts";
import { int, str } from "../../../../server/validate.ts";

export const onRequestGet = portal(async ({ env }) => {
  const { results } = await env.DB.prepare(
    "SELECT r.id, r.doc_id, r.doc_type AS section, r.title, r.note, r.requested_at, m.name AS requested_by FROM site_reviews r LEFT JOIN members m ON m.email = r.requested_by WHERE r.resolved_at IS NULL ORDER BY r.requested_at LIMIT 100",
  ).all();
  return json({ reviews: results });
});

export const onRequestPatch = portal(async ({ env, request, data }) => {
  if (!canPublish(data.member)) throw new HttpError(403, "Only Communications and admins can return drafts.");
  const body = await readJson(request, 4_000);
  const id = int(body, "id", { min: 1, max: 1e9, required: true })!;
  const note = str(body, "note", { max: 500, required: true });
  const r = await env.DB.prepare("SELECT title, requested_by FROM site_reviews WHERE id = ?1 AND resolved_at IS NULL").bind(id).first<{ title: string; requested_by: string }>();
  if (!r) throw new HttpError(404, "That review is already closed.");
  await env.DB.batch([
    notifyEmail(env.DB, r.requested_by, data.member.email, { kind: "returned", title: `Sent back: ${r.title}`, body: `${data.member.name}: ${note}`, section: "website" }),
    env.DB.prepare("UPDATE site_reviews SET resolved_at = strftime('%Y-%m-%dT%H:%M:%SZ','now'), resolved_by = ?1, outcome = 'returned', note = ?2 WHERE id = ?3 AND resolved_at IS NULL").bind(data.member.email, note, id),
    audit(env.DB, data.member.email, "return_draft", "site_review", id, { note }),
  ]);
  return json({ ok: true });
});
