/** POST /api/portal/site/docs/:id/review?section=… : { note? } asks a publisher to check and publish the draft. */
import { audit } from "../../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../../server/http.ts";
import { sanityConfig } from "../../../../../../server/sanity.ts";
import { loadInSection, sectionFrom } from "../../../../../../server/site-docs.ts";
import { mayEdit, ownerOf } from "../../../../../../server/site-store.ts";
import { notifyPublishers } from "../../../../../../server/notify.ts";
import { str } from "../../../../../../server/validate.ts";

export const onRequestPost = portal(async ({ env, request, params, data }) => {
  const t = sectionFrom(request);
  const c = sanityConfig(env);
  const { id, pair } = await loadInSection(c, t, params.id);
  if (!mayEdit(data.member, t, t.edit === "owner" ? await ownerOf(env.DB, id) : null)) throw new HttpError(403, "You can't change this.");
  if (!pair.draft) throw new HttpError(400, "Save your changes first; there's no draft to review.");
  const note = str(await readJson(request, 4_000), "note", { max: 500 });
  if (await env.DB.prepare("SELECT id FROM site_reviews WHERE doc_id = ?1 AND resolved_at IS NULL").bind(id).first()) return json({ ok: true, already: true });
  await env.DB.batch([
    env.DB.prepare("INSERT INTO site_reviews (doc_id, doc_type, title, note, requested_by) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id, t.id, String(pair.draft[t.titleField] ?? t.label), note, data.member.email),
    audit(env.DB, data.member.email, "request_review", `site:${t.type}`, null, { id }),
    notifyPublishers(env.DB, t.publish === "admins", data.member.email, { kind: "review", title: `Review requested: ${String(pair.draft[t.titleField] ?? t.label)}`, body: `${data.member.name} asked to publish a change in ${t.label}.${note ? ` Note: ${note}` : ""}`, section: "website" }),
  ]);
  return json({ ok: true }, 201);
});
