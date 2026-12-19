import { pageScope } from "../../../../server/action-guard.ts";
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { int, str } from "../../../../server/validate.ts";

/** Systems GSA officers get access to (from the board's transition tracker and systems assessment). */
export const SYSTEMS = [
  "DragonLink",
  "Microsoft Teams",
  "SharePoint / OneDrive",
  "Shared mailbox (dsogsa@drexel.edu)",
  "Sanity Studio",
  "Cloudflare",
  "GitHub",
  "Notion",
  "Instagram",
  "LinkedIn",
  "WhatsApp community",
  "SORC credit card",
  "GSA Lounge / room access",
  "Other",
] as const;

/** GET /api/portal/access?member_id=&open=1 : the access register. */
export const onRequestGet = portal(async ({ env, request, data }) => {
  const url = new URL(request.url);
  const memberId = url.searchParams.get("member_id");
  const openOnly = url.searchParams.get("open") === "1";
  const where: string[] = [];
  const binds: unknown[] = [];
  if (memberId) {
    if (!/^\d+$/.test(memberId)) throw new HttpError(400, "member_id must be a number.");
    binds.push(Number(memberId));
    where.push(`g.member_id = ?${binds.length}`);
  }
  const scope = pageScope(data,"team");
  if (scope === "own") {binds.push(data.member.id); where.push(`g.member_id = ?${binds.length}`);}
  if (scope === "department") {binds.push(data.member.department?.trim().toLowerCase()||""); where.push(`lower(trim(m.department)) = ?${binds.length} AND trim(m.department) <> ''`);}
  if (openOnly) where.push("g.revoked_at IS NULL");
  const { results } = await env.DB.prepare(
    "SELECT g.*, m.name AS member_name, m.email AS member_email, m.active AS member_active FROM access_grants g " +
      "JOIN members m ON m.id = g.member_id " +
      (where.length ? `WHERE ${where.join(" AND ")} ` : "") +
      "ORDER BY m.active ASC, g.revoked_at IS NOT NULL, m.name, g.system",
  )
    .bind(...binds)
    .all();
  return json({ grants: results, systems: SYSTEMS });
});

/** POST /api/portal/access (admin): record that someone was given access to a system. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request);
  const memberId = int(body, "member_id", { min: 1, max: 1e9, required: true })!;
  const system = str(body, "system", { max: 80, required: true })!;
  const level = str(body, "level", { max: 80 });
  const notes = str(body, "notes", { max: 500 });
  const member = await env.DB.prepare("SELECT id FROM members WHERE id = ?1").bind(memberId).first();
  if (!member) throw new HttpError(404, "That member isn't on the roster.");
  const [created] = await env.DB.batch([
    env.DB.prepare("INSERT INTO access_grants (member_id, system, level, notes, granted_by) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING *").bind(
      memberId,
      system,
      level,
      notes,
      data.member.email,
    ),
    audit(env.DB, data.member.email, "grant", "access_grant", null, { member_id: memberId, system, level }),
  ]);
  return json({ grant: created.results[0] }, 201);
});

