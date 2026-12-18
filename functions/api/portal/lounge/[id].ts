/** PATCH /api/portal/lounge/:id : { canceled: true } by whoever booked it, Student Life or an admin. */
import { audit } from "../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../server/http.ts";
import { isManager } from "../../../../server/inventory.ts";

export const onRequestPatch = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const b = await env.DB.prepare("SELECT id, booked_by, org_request_id FROM lounge_bookings WHERE id = ?1 AND canceled = 0").bind(id).first<{ id: number; booked_by: string; org_request_id: number | null }>();
  if (!b) throw new HttpError(404, "Not found.");
  if ((await readJson(request, 200)).canceled !== true) throw new HttpError(400, "Nothing to change.");
  if (b.booked_by !== data.member.email && !isManager(data.member)) throw new HttpError(403, "Whoever booked it, Student Life or an admin can cancel.");
  await env.DB.batch([
    env.DB.prepare("UPDATE lounge_bookings SET canceled = 1 WHERE id = ?1").bind(id),
    ...(b.org_request_id ? [env.DB.prepare("UPDATE org_requests SET status = 'canceled', decided_by = ?1, decided_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?2").bind(data.member.email, b.org_request_id)] : []),
    audit(env.DB, data.member.email, "cancel", "lounge_booking", id),
  ]);
  return json({ ok: true });
});
