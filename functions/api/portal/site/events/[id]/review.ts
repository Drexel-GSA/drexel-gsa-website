/** POST /api/portal/site/events/:id/review : { note? } asks Communications to check and publish the draft. */
import { audit } from "../../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../../server/http.ts";
import { docId, sanityConfig } from "../../../../../../server/sanity.ts";
import { assertCanEdit, loadPair } from "../../../../../../server/site-store.ts";
import { str } from "../../../../../../server/validate.ts";

export const onRequestPost = portal(async ({ env, params, request, data }) => {
  const id = docId(params.id);
  await assertCanEdit(env.DB, data.member, "event", id);
  const note = str(await readJson(request, 4_000), "note", { max: 500 });
  const pair = await loadPair(sanityConfig(env), id);
  if (!pair.draft) throw new HttpError(400, "Save your changes first; there's no draft to review.");
  const open = await env.DB.prepare("SELECT id FROM site_reviews WHERE doc_id = ?1 AND resolved_at IS NULL").bind(id).first();
  if (open) return json({ ok: true, already: true });
  await env.DB.batch([
    env.DB.prepare("INSERT INTO site_reviews (doc_id, doc_type, title, note, requested_by) VALUES (?1, 'event', ?2, ?3, ?4)").bind(id, String(pair.draft.title ?? "Event"), note, data.member.email),
    audit(env.DB, data.member.email, "request_review", "site:event", null, { id }),
  ]);
  return json({ ok: true }, 201);
});
