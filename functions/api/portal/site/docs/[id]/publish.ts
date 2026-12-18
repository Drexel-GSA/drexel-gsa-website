/** POST /api/portal/site/docs/:id/publish?section=… : { rev } puts the draft live. */
import { json, portal, readJson } from "../../../../../../server/http.ts";
import { sanityConfig } from "../../../../../../server/sanity.ts";
import { loadInSection, sectionFrom } from "../../../../../../server/site-docs.ts";
import { publish } from "../../../../../../server/site-store.ts";

export const onRequestPost = portal(async ({ env, request, params, data }) => {
  const t = sectionFrom(request);
  const c = sanityConfig(env);
  const { pair } = await loadInSection(c, t, params.id);
  const body = await readJson(request, 2_000);
  await publish(c, env.DB, data.member, pair, typeof body.rev === "string" ? body.rev : null);
  return json({ ok: true });
});
