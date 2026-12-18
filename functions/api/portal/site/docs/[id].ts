/**
 * GET    /api/portal/site/docs/:id?section=… : the document as the portal edits it (the draft if there is one).
 * PUT    /api/portal/site/docs/:id?section=… : { rev, values } saves into the draft. The live site changes on publish.
 * DELETE /api/portal/site/docs/:id?section=… : throws away the draft; the live version stays.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { fieldsFor } from "../../../../../server/content-types.ts";
import { sanityConfig } from "../../../../../server/sanity.ts";
import { loadInSection, sectionFrom, view } from "../../../../../server/site-docs.ts";
import { discard, loadPair, mayEdit, ownerOf, saveDraft } from "../../../../../server/site-store.ts";

export const onRequestGet = portal(async ({ env, request, params, data }) => {
  const t = sectionFrom(request);
  const c = sanityConfig(env);
  const { id, pair } = await loadInSection(c, t, params.id);
  return json({ doc: await view(env.DB, data.member, t, id, pair) });
});

export const onRequestPut = portal(async ({ env, request, params, data }) => {
  const t = sectionFrom(request);
  const c = sanityConfig(env);
  const { id, pair } = await loadInSection(c, t, params.id);
  if (!mayEdit(data.member, t, t.edit === "owner" ? await ownerOf(env.DB, id) : null)) throw new HttpError(403, "You can't change this. Ask Communications or an admin.");
  const body = await readJson(request, 400_000);
  const values = fieldsFor(t, (body.values ?? {}) as Record<string, unknown>);
  await saveDraft(c, pair, id, t.type as never, values, typeof body.rev === "string" ? body.rev : null);
  await audit(env.DB, data.member.email, "save_draft", `site:${t.type}`, null, { id, fields: Object.keys(values) }).run();
  return json({ doc: await view(env.DB, data.member, t, id, await loadPair(c, id)) });
});

export const onRequestDelete = portal(async ({ env, request, params, data }) => {
  const t = sectionFrom(request);
  const c = sanityConfig(env);
  const { id, pair } = await loadInSection(c, t, params.id);
  if (!mayEdit(data.member, t, t.edit === "owner" ? await ownerOf(env.DB, id) : null)) throw new HttpError(403, "You can't change this.");
  await discard(c, env.DB, data.member, pair);
  return json({ ok: true });
});
