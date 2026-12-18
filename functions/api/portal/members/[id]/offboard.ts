import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, requireAdmin } from "../../../../../server/http.ts";
import type { Member } from "../../../../../server/types.ts";
import { forgetProfile } from "../../../../../server/profile.ts";
import { activeAdminCount, isPermanentAdmin, PERMANENT_ADMIN_MESSAGE } from "../../../../../server/members.ts";

/**
 * POST /api/portal/members/:id/offboard (admin): removes portal sign-in at once and returns
 * the access still recorded as open in other systems, as a checklist to revoke by hand.
 * Their profile, photo and resume are deleted; name, position and dates stay as the record of who served.
 * Office access they hold is marked "being removed" (cards and keys must be taken back by hand); waiting requests are withdrawn.
 * Remove the person from the Cloudflare Access policy too if they are listed there by email.
 */
export const onRequestPost = portal(async (ctx) => {
  const { env, data } = ctx;
  requireAdmin(data.member);
  const id = idParam(ctx);
  const target = await env.DB.prepare("SELECT * FROM members WHERE id = ?1").bind(id).first<Member>();
  if (!target) throw new HttpError(404, "Not found.");
  if (isPermanentAdmin(target.email)) throw new HttpError(409, PERMANENT_ADMIN_MESSAGE);
  if (target.id === data.member.id) throw new HttpError(409, "You can't offboard yourself. Ask another admin.");
  if (target.role === "admin" && target.active && (await activeAdminCount(env.DB)) <= 1) {
    throw new HttpError(409, "The portal needs at least one active admin.");
  }

  await env.DB.batch([
    env.DB.prepare(
      "UPDATE members SET active = 0, offboarded_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), " +
        "updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1",
    ).bind(id),
    ...forgetProfile(env.DB, id),
    env.DB.prepare(
      "UPDATE office_access SET status = CASE status WHEN 'active' THEN 'removing' ELSE 'withdrawn' END, " +
        "closed_at = CASE status WHEN 'requested' THEN strftime('%Y-%m-%dT%H:%M:%SZ', 'now') END, closed_by = CASE status WHEN 'requested' THEN ?2 END, " +
        "updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE member_id = ?1 AND status IN ('active', 'requested')",
    ).bind(id, data.member.email),
    audit(env.DB, data.member.email, "offboard", "member", id, { email: target.email }),
  ]);
  const { results: openAccess } = await env.DB.prepare(
    "SELECT id, system, level, notes, granted_at FROM access_grants WHERE member_id = ?1 AND revoked_at IS NULL ORDER BY system",
  )
    .bind(id)
    .all();
  const { results: officeAccess } = await env.DB.prepare(
    "SELECT id, space, kind, key_number FROM office_access WHERE member_id = ?1 AND status = 'removing' ORDER BY space",
  )
    .bind(id)
    .all();
  return json({ offboarded: target.email, openAccess, officeAccess });
});
