import { requireRootForPolicy } from "../../../../../server/action-guard.ts";
import { audit } from "../../../../../server/advanced/guard.ts";
import { loadLevels } from "../../../../../server/advanced/calendar.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { int, str } from "../../../../../server/advanced/validate.ts";
import { DEPARTMENTS } from "../../../../../web/components/portal-advanced/api.ts";
import { isLevel, levelFor } from "../../../../../web/components/portal-advanced/calendar-rules.ts";

/**
 * GET /api/portal/calendar/levels (admin): each department's calendar level, people with a level of their own,
 * and every active member's resulting level.
 */
export const onRequestGet = portal(async ({ env, data }) => {
  requireAdmin(data.member);
  const [levels, members] = await Promise.all([
    loadLevels(env.DB),
    env.DB.prepare("SELECT id, name, role, department, title FROM members WHERE active = 1 ORDER BY name").all<{ id: number; name: string; role: string; department: string | null; title: string | null }>(),
  ]);
  const names = new Map<string, string>();
  for (const d of [...DEPARTMENTS, ...members.results.map((m) => m.department), ...levels.departments.map((d) => d.department)]) {
    if (d && !names.has(d.toLowerCase())) names.set(d.toLowerCase(), d);
  }
  const departments = [...names.values()].map((department) => ({
    department,
    level: levels.departments.find((d) => d.department.toLowerCase() === department.toLowerCase())?.level ?? null,
    people: members.results.filter((m) => m.department?.toLowerCase() === department.toLowerCase()).length,
  }));
  const people = members.results.map((m) => ({ ...m, own: levels.people.find((p) => p.member_id === m.id)?.level ?? null, level: levelFor(m, levels.departments, levels.people) }));
  return json({ departments, people });
});

/**
 * PUT /api/portal/calendar/levels (admin): { department, level } sets a department's level (level null goes back to the default);
 * { member_id, level } gives one person their own level (null removes it).
 */
export const onRequestPut = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  requireRootForPolicy(data);
  const body = await readJson(request);
  const level = body.level ?? null;
  if (level !== null && !isLevel(level)) throw new HttpError(400, "The level must be view, own or all.");
  if ("member_id" in body) {
    const id = int(body, "member_id", { min: 1, max: 1e9, required: true })!;
    if (!(await env.DB.prepare("SELECT id FROM members WHERE id = ?1").bind(id).first())) throw new HttpError(404, "No such member.");
    await env.DB.batch([
      level === null
        ? env.DB.prepare("DELETE FROM calendar_people WHERE member_id = ?1").bind(id)
        : env.DB.prepare("INSERT INTO calendar_people (member_id, level, updated_by) VALUES (?1, ?2, ?3) ON CONFLICT (member_id) DO UPDATE SET level = excluded.level, updated_by = excluded.updated_by, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')").bind(id, level, data.member.email),
      audit(env.DB, data.member.email, "calendar_level", "member", id, { level }),
    ]);
    return json({ ok: true });
  }
  const department = str(body, "department", { max: 100, required: true })!;
  await env.DB.batch([
    level === null
      ? env.DB.prepare("DELETE FROM calendar_levels WHERE department = ?1").bind(department)
      : env.DB.prepare("INSERT INTO calendar_levels (department, level, updated_by) VALUES (?1, ?2, ?3) ON CONFLICT (department) DO UPDATE SET level = excluded.level, updated_by = excluded.updated_by, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')").bind(department, level, data.member.email),
    audit(env.DB, data.member.email, "calendar_level", "department", null, { department, level }),
  ]);
  return json({ ok: true });
});
