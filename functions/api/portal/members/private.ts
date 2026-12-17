import { json, portal, requireAdmin } from "../../../../server/http.ts";

/**
 * GET /api/portal/members/private (admin): the personal details admins keep for everyone on the board,
 * for the list view: phone, birthday, dietary needs, shirt size, co-op, and whether they are in the WhatsApp group.
 */
export const onRequestGet = portal(async ({ env, data }) => {
  requireAdmin(data.member);
  const { results } = await env.DB.prepare(
    "SELECT m.id, p.phone, p.dob, p.dietary, p.shirt, p.coop, " +
      "EXISTS (SELECT 1 FROM access_grants g WHERE g.member_id = m.id AND g.system = 'WhatsApp community' AND g.revoked_at IS NULL) AS whatsapp " +
      "FROM members m LEFT JOIN member_profiles p ON p.member_id = m.id WHERE m.active = 1",
  ).all();
  return json({ people: results });
});
