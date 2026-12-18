/**
 * PATCH  /api/portal/calendar/tasks/:id : { done: boolean }
 * DELETE /api/portal/calendar/tasks/:id : the creator, the owner or an admin removes it.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";

type Task = { id: number; created_by: string; owner_member_id: number | null };

export const onRequestPatch = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const done = (await readJson(request, 500)).done === true;
  const r = await env.DB.prepare("UPDATE event_tasks SET done_at = ?1, done_by = ?2 WHERE id = ?3").bind(done ? new Date().toISOString() : null, done ? data.member.email : null, id).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found.");
  await audit(env.DB, data.member.email, done ? "complete" : "reopen", "event_task", id).run();
  return json({ ok: true });
});

export const onRequestDelete = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, data } = ctx;
  const t = await env.DB.prepare("SELECT id, created_by, owner_member_id FROM event_tasks WHERE id = ?1").bind(id).first<Task>();
  if (!t) throw new HttpError(404, "Not found.");
  if (data.member.role !== "admin" && t.created_by !== data.member.email && t.owner_member_id !== data.member.id) throw new HttpError(403, "Only the person who added it, its owner or an admin can remove it.");
  await env.DB.batch([env.DB.prepare("DELETE FROM event_tasks WHERE id = ?1").bind(id), audit(env.DB, data.member.email, "delete", "event_task", id)]);
  return json({ ok: true });
});
