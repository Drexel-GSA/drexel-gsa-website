import { requireRootForPolicy } from "../../../../../server/action-guard.ts";
import { superAdmin } from "../../../../../server/portal-permissions.ts";
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, requireAdmin } from "../../../../../server/http.ts";
import type { Member } from "../../../../../server/types.ts";
import { forgetProfile } from "../../../../../server/profile.ts";
import { bootstrapAdmins } from "../../../../../server/auth.ts";
import { activeAdminCount } from "../../../../../server/members.ts";
import { openLoans } from "../../../../../server/inventory.ts";

/**
 * POST /api/portal/members/:id/offboard (admin): removes portal sign-in at once and returns
 * the access still recorded as open in other systems, as a checklist to revoke by hand.
 * Their profile, photo and resume are deleted; name, position and dates stay as the record of who served.
 * Remove the person from the Cloudflare Access policy too if they are listed there by email.
 */
export const onRequestPost = portal(async (ctx) => {
  const { env, data } = ctx;
  requireAdmin(data.member);
  requireRootForPolicy(data);
  const id = idParam(ctx);
  const target = await env.DB.prepare("SELECT * FROM members WHERE id = ?1").bind(id).first<Member>();
  if (!target) throw new HttpError(404, "Not found.");
  if (target.role === "admin" && !superAdmin(env,data.member)) throw new HttpError(403,"Only the super admin can offboard admins.");
  if (target.id === data.member.id) throw new HttpError(409, "You can't offboard yourself. Ask another admin.");
  if (bootstrapAdmins(env).includes(target.email.toLowerCase())) {
    throw new HttpError(409, "This is the GSA's default admin account and can't be offboarded. Change BOOTSTRAP_ADMINS in Cloudflare first.");
  }
  if (target.role === "admin" && target.active && (await activeAdminCount(env.DB)) <= 1) {
    throw new HttpError(409, "The portal needs at least one active admin.");
  }

  const loans = await openLoans(env.DB, target.id);
  if (loans.length) {
    throw new HttpError(409, `${target.name} still has ${loans.map((l) => `${l.quantity > 1 ? `${l.quantity} × ` : ""}${l.name}`).join(", ")} checked out. Return it in Inventory first.`);
  }

  const officeOutstanding = (await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM office_access WHERE member_id = ?1 AND status IN ('requested', 'active', 'removing')",
  ).bind(id).first<{ n: number }>())?.n ?? 0;

  await env.DB.batch([
    env.DB.prepare(
      "UPDATE members SET active = 0, offboarded_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), " +
        "updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1",
    ).bind(id),
    ...forgetProfile(env.DB, id),
    audit(env.DB, data.member.email, "offboard", "member", id, { email: target.email }),
  ]);
  const { results: openAccess } = await env.DB.prepare(
    "SELECT id, system, level, notes, granted_at FROM access_grants WHERE member_id = ?1 AND revoked_at IS NULL ORDER BY system",
  )
    .bind(id)
    .all();
  return json({ offboarded: target.email, openAccess, officeOutstanding });
});

