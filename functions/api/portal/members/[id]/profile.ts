import { pageScope, requireMemberScope } from "../../../../../server/action-guard.ts";
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import { loadProfile, mayEdit, readProfile, saveProfile } from "../../../../../server/profile.ts";
import type { Member } from "../../../../../server/types.ts";

/** GET /api/portal/members/:id/profile: everything for the person and admins, the shared part for the rest of the board. */
export const onRequestGet = portal(async (ctx) => {
  const id = idParam(ctx);
  const scope = pageScope(ctx.data,"team");
  await requireMemberScope(ctx.env.DB,ctx.data,scope,id);
  return json(await loadProfile(ctx.env.DB, id, mayEdit(ctx.data.member, id) && (scope === "all" || ctx.data.member.id === id)));
});

/** PATCH /api/portal/members/:id/profile: the person themselves, or an admin. The log names the fields, never their contents. */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const id = idParam(ctx);
  const scope = pageScope(data,"team","edit");
  await requireMemberScope(env.DB,data,scope,id);
  if (scope !== "all" && data.member.id !== id) throw new HttpError(403,"Only you can change your private profile.");
  if (!mayEdit(data.member, id)) throw new HttpError(403, "You can only change your own profile.");
  const target = await env.DB.prepare("SELECT * FROM members WHERE id = ?1").bind(id).first<Member>();
  if (!target) throw new HttpError(404, "Not found.");
  if (!target.active) throw new HttpError(409, `${target.name} has left the board.`);
  const values = readProfile(await readJson(request), { admin: data.member.role === "admin" });
  const fields = Object.keys(values);
  if (fields.length) {
    await env.DB.batch([saveProfile(env.DB, id, values, data.member.email), audit(env.DB, data.member.email, "update", "profile", id, { fields })]);
  }
  return json(await loadProfile(env.DB, id, true));
});

