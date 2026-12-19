import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { bool } from "../../../../../server/advanced/validate.ts";
import { readAdvisor } from "../../../../../server/advanced/advisors.ts";

/** PATCH /api/portal/advisors/:id (admin): change details, or { active: false } when they move on. */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  requireAdmin(data.member);
  const id = idParam(ctx);
  const body = await readJson(request);
  const values: Record<string, unknown> = readAdvisor(body, true);
  if ("active" in body) values.active = bool(body, "active") ? 1 : 0;
  const cols = Object.keys(values);
  if (!cols.length) throw new HttpError(400, "Nothing to change.");
  const found = await env.DB.prepare("SELECT id FROM advisors WHERE id = ?1").bind(id).first();
  if (!found) throw new HttpError(404, "Not found.");
  await env.DB.batch([
    env.DB.prepare(`UPDATE advisors SET ${cols.map((c, i) => `${c} = ?${i + 1}`).join(", ")}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?${cols.length + 1}`).bind(...cols.map((c) => values[c]), id),
    audit(env.DB, data.member.email, "edit", "advisor", id, { fields: cols }),
  ]);
  return json({ ok: true });
});
