/**
 * POST /api/portal/site/team/sync    : admins copy the roster's About-page profiles into a draft of the current board.
 * Studio-added entries stay; portal entries are replaced. Nothing goes live until someone publishes.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/http.ts";
import { sanityConfig, sanityQuery } from "../../../../../server/sanity.ts";
import { type BoardMember, mergeBoard, type SiteProfile } from "../../../../../server/site.ts";
import { current, loadPair, saveDraft } from "../../../../../server/site-store.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request, 2_000);
  const c = sanityConfig(env);
  const ref = await sanityQuery<string | null>(c, `*[_type == "siteSettings" && !(_id in path("drafts.**"))][0].currentBoardTerm._ref`);
  if (!ref) throw new HttpError(400, "Pick the current board term in Studio (Site settings) first.");
  const pair = await loadPair(c, ref);
  const doc = current(pair);
  if (!doc || doc._type !== "boardTerm") throw new HttpError(400, "The current board term couldn't be found.");
  const { results } = await env.DB.prepare(
    `SELECT p.member_id, m.name, p.show, p.position, p.site_department, p.bio, p.headshot_asset, p.headshot_alt, p.sort
       FROM site_profiles p JOIN members m ON m.id = p.member_id WHERE m.active = 1`,
  ).all<SiteProfile>();
  const diff = mergeBoard((doc.members as BoardMember[] | undefined) ?? [], results);
  if (body.preview === true) return json({ preview: true, ...diff, members: undefined });
  await saveDraft(c, pair, ref, "boardTerm", { members: diff.members }, null);
  await audit(env.DB, data.member.email, "sync_board", "site:boardTerm", null, { added: diff.added, removed: diff.removed, updated: diff.updated }).run();
  return json({ added: diff.added, removed: diff.removed, updated: diff.updated, termId: ref });
});
