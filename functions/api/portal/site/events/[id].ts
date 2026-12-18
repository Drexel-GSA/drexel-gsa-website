/**
 * GET    /api/portal/site/events/:id : the event as the portal edits it (draft if there is one).
 * PUT    /api/portal/site/events/:id : { rev, fields } saves into the draft. Live site changes only on publish.
 * DELETE /api/portal/site/events/:id : throws away the draft; the live version stays.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { docId, sanityConfig } from "../../../../../server/sanity.ts";
import { eventFields } from "../../../../../server/site.ts";
import { assertCanEdit, current, discard, eventView, loadPair, ownerOf, saveDraft } from "../../../../../server/site-store.ts";

const param = (p: Record<string, string | string[]>) => docId(p.id);

export const onRequestGet = portal(async ({ env, params, data }) => {
  const id = param(params);
  const pair = await loadPair(sanityConfig(env), id);
  const doc = current(pair);
  if (!doc || doc._type !== "event") throw new HttpError(404, "Not found.");
  return json({ event: eventView(pair, await ownerOf(env.DB, id), data.member), projectId: env.SANITY_PROJECT_ID, dataset: env.SANITY_DATASET || "production" });
});

export const onRequestPut = portal(async ({ env, params, request, data }) => {
  const id = param(params);
  await assertCanEdit(env.DB, data.member, "event", id);
  const body = await readJson(request, 60_000);
  const fields = eventFields((body.fields ?? {}) as Record<string, unknown>);
  const rev = typeof body.rev === "string" ? body.rev : null;
  const c = sanityConfig(env);
  const pair = await loadPair(c, id);
  if (!current(pair)) throw new HttpError(404, "Not found.");
  await saveDraft(c, pair, id, "event", fields, rev);
  await audit(env.DB, data.member.email, "save_draft", "site:event", null, { id, fields: Object.keys(fields).filter((k) => (fields as Record<string, unknown>)[k] !== undefined) }).run();
  const after = await loadPair(c, id);
  return json({ event: eventView(after, await ownerOf(env.DB, id), data.member) });
});

export const onRequestDelete = portal(async ({ env, params, data }) => {
  const id = param(params);
  await assertCanEdit(env.DB, data.member, "event", id);
  const c = sanityConfig(env);
  await discard(c, env.DB, data.member, await loadPair(c, id));
  return json({ ok: true });
});
