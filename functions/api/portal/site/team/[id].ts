/**
 * PUT /api/portal/site/team/:memberId : About-page profile.
 * Anyone may set their own bio and photo. Only admins choose who is shown, their position, group and order.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import { imageRef } from "../../../../../server/site.ts";
import { int, str } from "../../../../../server/validate.ts";

export const onRequestPut = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const id = idParam(ctx);
  const admin = data.member.role === "admin";
  if (!admin && id !== data.member.id) throw new HttpError(403, "You can only change your own profile.");
  const member = await env.DB.prepare("SELECT id FROM members WHERE id = ?1 AND active = 1").bind(id).first();
  if (!member) throw new HttpError(404, "Not found.");
  const body = await readJson(request, 10_000);
  const existing = await env.DB.prepare("SELECT * FROM site_profiles WHERE member_id = ?1").bind(id).first<Record<string, unknown>>();
  const photo = body.headshot === undefined ? undefined : imageRef(body.headshot, "Photo");
  const next = {
    bio: body.bio === undefined ? existing?.bio ?? null : str(body, "bio", { max: 1500 }),
    headshot_asset: photo === undefined ? existing?.headshot_asset ?? null : photo?.asset._ref ?? null,
    headshot_alt: photo === undefined ? existing?.headshot_alt ?? null : photo?.alt ?? null,
    show: admin && body.show !== undefined ? (body.show === true ? 1 : 0) : (existing?.show as number | undefined) ?? 0,
    position: admin && body.position !== undefined ? str(body, "position", { max: 100 }) : (existing?.position as string | null | undefined) ?? null,
    site_department: admin && body.site_department !== undefined ? str(body, "site_department", { max: 60 }) : (existing?.site_department as string | null | undefined) ?? null,
    sort: admin && body.sort !== undefined ? int(body, "sort", { min: 0, max: 999 }) ?? 100 : (existing?.sort as number | undefined) ?? 100,
  };
  if (next.show && !next.position) throw new HttpError(400, "Add a position before showing someone on the website.");
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO site_profiles (member_id, show, position, site_department, bio, headshot_asset, headshot_alt, sort, updated_by, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
       ON CONFLICT(member_id) DO UPDATE SET show = ?2, position = ?3, site_department = ?4, bio = ?5, headshot_asset = ?6,
         headshot_alt = ?7, sort = ?8, updated_by = ?9, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')`,
    ).bind(id, next.show, next.position, next.site_department, next.bio, next.headshot_asset, next.headshot_alt, next.sort, data.member.email),
    audit(env.DB, data.member.email, "update", "site_profile", id, { fields: Object.keys(body) }),
  ]);
  return json({ ok: true });
});
