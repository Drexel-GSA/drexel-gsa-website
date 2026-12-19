import { audit } from "../../../../../server/advanced/guard.ts";
import { json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { readAdvisor } from "../../../../../server/advanced/advisors.ts";

/** GET /api/portal/advisors (admin): staff and faculty the board works with. */
export const onRequestGet = portal(async ({ env, data }) => {
  requireAdmin(data.member);
  const { results } = await env.DB.prepare("SELECT * FROM advisors ORDER BY active DESC, name").all();
  return json({ advisors: results });
});

/** POST /api/portal/advisors (admin): add an advisor. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const a = readAdvisor(await readJson(request));
  const [created] = await env.DB.batch([
    env.DB.prepare("INSERT INTO advisors (name, title, office, email, phone, handles, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) RETURNING id").bind(a.name, a.title, a.office, a.email, a.phone, a.handles, a.notes),
    audit(env.DB, data.member.email, "create", "advisor", null, { name: a.name }),
  ]);
  return json({ id: (created.results[0] as { id: number }).id }, 201);
});
