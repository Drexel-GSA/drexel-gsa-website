import { requireRootForPolicy } from "../../../../server/action-guard.ts";
import { superAdmin } from "../../../../server/portal-permissions.ts";
import { audit } from "../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { bootstrapAdmins } from "../../../../server/auth.ts";
import { activeAdminCount } from "../../../../server/members.ts";
import type { Member } from "../../../../server/types.ts";
import { bool, oneOf, str } from "../../../../server/validate.ts";

/** PATCH /api/portal/members/:id (admin): change name, role, department, title or active. */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  requireAdmin(data.member);
  requireRootForPolicy(data);
  const id = idParam(ctx);
  const current = await env.DB.prepare("SELECT * FROM members WHERE id = ?1").bind(id).first<Member>();
  if (!current) throw new HttpError(404, "Not found.");

  const body = await readJson(request);
  const next = {
    name: str(body, "name", { max: 100 }) ?? current.name,
    role: oneOf(body, "role", ["admin", "officer"] as const) ?? current.role,
    department: "department" in body ? str(body, "department", { max: 100 }) : current.department,
    title: "title" in body ? str(body, "title", { max: 100 }) : current.title,
    active: bool(body, "active") ?? Boolean(current.active),
  };
  if ((current.role === "admin" || next.role === "admin") && !superAdmin(env,data.member)) throw new HttpError(403,"Only the super admin can change admin accounts.");
  const losesAdmin = current.role === "admin" && current.active && (next.role !== "admin" || !next.active);
  // The GSA's shared account (BOOTSTRAP_ADMINS) is the permanent default admin and can't be demoted here.
  if (losesAdmin && bootstrapAdmins(env).includes(current.email.toLowerCase())) {
    throw new HttpError(409, "This is the GSA's default admin account. To change it, update BOOTSTRAP_ADMINS in Cloudflare first.");
  }
  if (losesAdmin && (await activeAdminCount(env.DB)) <= 1) {
    throw new HttpError(409, "The portal needs at least one active admin. Make someone else an admin first.");
  }

  const [updated] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE members SET name = ?1, role = ?2, department = ?3, title = ?4, active = ?5, " +
        "offboarded_at = CASE WHEN ?5 = 1 THEN NULL ELSE offboarded_at END, " +
        "updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?6 RETURNING *",
    ).bind(next.name, next.role, next.department, next.title, next.active ? 1 : 0, id),
    audit(env.DB, data.member.email, "update", "member", id, { before: pick(current), after: next }),
  ]);
  return json({ member: updated.results[0] });
});

function pick(m: Member) {
  return { name: m.name, role: m.role, department: m.department, title: m.title, active: Boolean(m.active) };
}

