import { isOrgRole, normalizedDepartment } from "../../../../server/department-policy.ts";
import { HttpError, json, portal } from "../../../../server/http.ts";
import { canSeePolicyMember } from "../../../../server/portal-permissions.ts";
import { previewRole } from "../../../../server/role-preview.ts";
import { readPolicyContext } from "./policy.ts";

/** GET only; this is a synthetic position template, not a new session or permission override. */
export const onRequestGet = portal(async ctx => {
  if (ctx.request.method !== "GET") throw new HttpError(405, "Role preview is read-only.");
  const { actor, access, members, flags, policy } = await readPolicyContext(ctx);
  const params = new URL(ctx.request.url).searchParams;
  const position = params.get("position") ?? "chair";
  const role = params.get("role") ?? (position === "president" || position === "evp" ? "admin" : "officer");
  if (!isOrgRole(position) || (role !== "admin" && role !== "officer")) throw new HttpError(400, "Choose a valid position and account type.");
  if ((position === "president" || position === "evp") && role !== "admin") throw new HttpError(400, "Executive templates require an admin account.");
  // Do not disclose another department's rules to a delegated administrator.
  const allowed = members.filter(member => canSeePolicyMember(ctx.env, actor, access, member));
  const departments = Array.from(new Map(allowed.filter(m => normalizedDepartment(m.department)).map(m => [normalizedDepartment(m.department), m.department!.trim()])).values()).sort();
  const requested = params.get("department");
  const department = requested === null ? null : departments.find(d => normalizedDepartment(d) === normalizedDepartment(requested)) ?? null;
  if (requested !== null && !department) throw new HttpError(400, "Choose an available department.");
  const result = previewRole(position, department, role, policy, flags);
  return json({ ...result, departments });
});
