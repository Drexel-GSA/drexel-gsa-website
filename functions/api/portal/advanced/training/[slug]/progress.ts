import { HttpError, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { moduleBySlug } from "../../../../../../server/advanced/training.ts";

/**
 * PUT /api/portal/training/:slug/progress { state } : where the signed-in member is in this training,
 * so they can pick up where they left off on any device. DELETE starts them over.
 */
export const onRequestPut = portal(async ({ env, data, params, request }) => {
  const m = await moduleBySlug(env.DB, String(params.slug ?? ""));
  if (!m.active || !m.published_at) throw new HttpError(404, "No such training.");
  const body = await readJson(request, 30_000);
  const state = body.state;
  if (!state || typeof state !== "object" || Array.isArray(state) || !Number.isInteger((state as { at?: unknown }).at)) throw new HttpError(400, "Send the place in the training as state.");
  await env.DB.prepare(
    "INSERT INTO training_progress (member_id, module_id, version, state) VALUES (?1, ?2, ?3, ?4) " +
      "ON CONFLICT (member_id, module_id) DO UPDATE SET version = excluded.version, state = excluded.state, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')",
  ).bind(data.member.id, m.id, m.version, JSON.stringify(state)).run();
  return json({ ok: true });
});

export const onRequestDelete = portal(async ({ env, data, params }) => {
  const m = await moduleBySlug(env.DB, String(params.slug ?? ""));
  await env.DB.prepare("DELETE FROM training_progress WHERE member_id = ?1 AND module_id = ?2").bind(data.member.id, m.id).run();
  return json({ ok: true });
});
