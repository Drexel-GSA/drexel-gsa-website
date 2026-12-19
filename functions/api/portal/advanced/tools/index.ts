import { requireRootForPolicy } from "../../../../../server/action-guard.ts";
import { audit } from "../../../../../server/advanced/guard.ts";
import { loadTool } from "../../../../../server/advanced/finance.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { int, str } from "../../../../../server/advanced/validate.ts";
import { DEPARTMENTS } from "../../../../../web/components/portal-advanced/api.ts";
import { isTool, isToolLevel, TOOLS, toolLevelFor } from "../../../../../web/components/portal-advanced/finance-rules.ts";

/** GET /api/portal/tools (admin): for each tool, each department's level and every active member's resulting level. */
export const onRequestGet = portal(async ({ env, data }) => {
  requireAdmin(data.member);
  const members = (await env.DB.prepare("SELECT id, name, role, department, title FROM members WHERE active = 1 ORDER BY name").all<{ id: number; name: string; role: string; department: string | null; title: string | null }>()).results;
  const tools = [];
  for (const t of TOOLS) {
    const l = await loadTool(env.DB, t.key);
    const names = new Map<string, string>();
    for (const d of [...DEPARTMENTS, ...members.map((m) => m.department), ...l.departments.map((d) => d.department)]) if (d && !names.has(d.toLowerCase())) names.set(d.toLowerCase(), d);
    tools.push({
      key: t.key,
      label: t.label,
      text: t.text,
      fallback: t.fallback,
      levels: t.levels,
      departments: [...names.values()].map((department) => ({
        department,
        level: l.departments.find((d) => d.department.toLowerCase() === department.toLowerCase())?.level ?? null,
        people: members.filter((m) => m.department?.toLowerCase() === department.toLowerCase()).length,
      })),
      people: members.map((m) => ({ ...m, own: l.people.find((p) => p.member_id === m.id)?.level ?? null, level: toolLevelFor(t.key, m, l.departments, l.people) })),
    });
  }
  return json({ tools });
});

/** PUT (admin) { tool, department, level } or { tool, member_id, level }; level null goes back to the default. */
export const onRequestPut = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  requireRootForPolicy(data);
  const body = await readJson(request);
  if (!isTool(body.tool)) throw new HttpError(400, "Unknown tool.");
  const level = body.level ?? null;
  if (level !== null && !isToolLevel(level)) throw new HttpError(400, "The level must be none, see, record or manage.");
  const now = "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')";
  if ("member_id" in body) {
    const id = int(body, "member_id", { min: 1, max: 1e9, required: true })!;
    if (!(await env.DB.prepare("SELECT id FROM members WHERE id = ?1").bind(id).first())) throw new HttpError(404, "No such member.");
    await env.DB.batch([
      level === null
        ? env.DB.prepare("DELETE FROM tool_people WHERE tool = ?1 AND member_id = ?2").bind(body.tool, id)
        : env.DB.prepare(`INSERT INTO tool_people (tool, member_id, level, updated_by) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (tool, member_id) DO UPDATE SET level = excluded.level, updated_by = excluded.updated_by, updated_at = ${now}`).bind(body.tool, id, level, data.member.email),
      audit(env.DB, data.member.email, "tool_level", "member", id, { tool: body.tool, level }),
    ]);
    return json({ ok: true });
  }
  const department = str(body, "department", { max: 100, required: true })!;
  await env.DB.batch([
    level === null
      ? env.DB.prepare("DELETE FROM tool_levels WHERE tool = ?1 AND department = ?2").bind(body.tool, department)
      : env.DB.prepare(`INSERT INTO tool_levels (tool, department, level, updated_by) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (tool, department) DO UPDATE SET level = excluded.level, updated_by = excluded.updated_by, updated_at = ${now}`).bind(body.tool, department, level, data.member.email),
    audit(env.DB, data.member.email, "tool_level", "department", null, { tool: body.tool, department, level }),
  ]);
  return json({ ok: true });
});
