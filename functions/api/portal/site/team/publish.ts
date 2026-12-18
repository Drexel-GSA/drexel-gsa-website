/** POST /api/portal/site/team/publish : { rev } admins put the synced board live on the About page. */
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/http.ts";
import { sanityConfig, sanityQuery } from "../../../../../server/sanity.ts";
import { loadPair, publish } from "../../../../../server/site-store.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request, 2_000);
  const c = sanityConfig(env);
  const ref = await sanityQuery<string | null>(c, `*[_type == "siteSettings" && !(_id in path("drafts.**"))][0].currentBoardTerm._ref`);
  if (!ref) throw new HttpError(400, "No current board term is set.");
  await publish(c, env.DB, data.member, await loadPair(c, ref), typeof body.rev === "string" ? body.rev : null);
  return json({ ok: true });
});
