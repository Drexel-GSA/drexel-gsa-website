/** PUT /api/portal/settings/sl-lead (admin): { 1: days, 2: days, 3: days } Drexel Student Life's event-form lead time per level. */
import { audit } from "../../../../server/guard.ts";
import { json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { SL_LEAD_KEY } from "../../../../server/event-plans.ts";
import { int } from "../../../../server/validate.ts";

export const onRequestPut = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request, 500);
  const v = { 1: int(body, "1", { min: 0, max: 120, required: true }), 2: int(body, "2", { min: 0, max: 120, required: true }), 3: int(body, "3", { min: 0, max: 120, required: true }) };
  await env.DB.batch([
    env.DB.prepare("INSERT INTO settings (key, value, updated_by) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2, updated_by = ?3, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')").bind(SL_LEAD_KEY, JSON.stringify(v), data.member.email),
    audit(env.DB, data.member.email, "update", "setting", null, { key: SL_LEAD_KEY, ...v }),
  ]);
  return json({ ok: true, value: v });
});
