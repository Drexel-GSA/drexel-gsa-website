/**
 * GET /api/portal/site/team : About-page profiles. Admins see everyone on the roster; others see their own.
 * Also says whether the About page has unpublished board changes.
 */
import { json, portal } from "../../../../../server/http.ts";
import { sanityConfig, sanityQuery } from "../../../../../server/sanity.ts";
import { loadPair } from "../../../../../server/site-store.ts";

export const onRequestGet = portal(async ({ env, data }) => {
  const admin = data.member.role === "admin";
  const { results } = await env.DB.prepare(
    `SELECT m.id AS member_id, m.name, m.title, m.department, COALESCE(p.show, 0) AS show, p.position, p.site_department, p.bio,
            p.headshot_asset, p.headshot_alt, COALESCE(p.sort, 100) AS sort, p.updated_at
       FROM members m LEFT JOIN site_profiles p ON p.member_id = m.id
      WHERE m.active = 1 ${admin ? "" : "AND m.id = ?1"}
      ORDER BY COALESCE(p.sort, 100), m.name`,
  )
    .bind(...(admin ? [] : [data.member.id]))
    .all();
  let term: { id: string; academicYear: string | null; hasDraft: boolean; rev: string | null } | null = null;
  if (admin && env.SANITY_WRITE_TOKEN) {
    const c = sanityConfig(env);
    const ref = await sanityQuery<string | null>(c, `*[_type == "siteSettings" && !(_id in path("drafts.**"))][0].currentBoardTerm._ref`);
    if (ref) {
      const pair = await loadPair(c, ref);
      const doc = pair.draft ?? pair.published;
      term = { id: ref, academicYear: (doc?.academicYear as string) ?? null, hasDraft: !!pair.draft, rev: pair.draft?._rev ?? null };
    }
  }
  return json({ profiles: results, term, projectId: env.SANITY_PROJECT_ID, dataset: env.SANITY_DATASET || "production" });
});
