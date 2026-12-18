/** POST /api/portal/site/events/:id/publish : { rev } Communications and admins put the draft live. */
import { json, portal, readJson } from "../../../../../../server/http.ts";
import { docId, sanityConfig } from "../../../../../../server/sanity.ts";
import { loadPair, publish } from "../../../../../../server/site-store.ts";

export const onRequestPost = portal(async ({ env, params, request, data }) => {
  const id = docId(params.id);
  const body = await readJson(request, 2_000);
  const c = sanityConfig(env);
  await publish(c, env.DB, data.member, await loadPair(c, id), typeof body.rev === "string" ? body.rev : null);
  return json({ ok: true });
});
