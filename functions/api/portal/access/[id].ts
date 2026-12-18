import { audit } from "../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { str } from "../../../../server/validate.ts";

/** PATCH /api/portal/access/:id (admin): { revoked: true, notes? } marks access as removed in that system. */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  requireAdmin(data.member);
  const id = idParam(ctx);
  const body = await readJson(request);
  if (body.revoked !== true) throw new HttpError(400, "Send { \"revoked\": true } after removing the access in that system.");
  const notes = str(body, "notes", { max: 500 });
  const grant = await env.DB.prepare("SELECT id, revoked_at FROM access_grants WHERE id = ?1").bind(id).first<{ revoked_at: string | null }>();
  if (!grant) throw new HttpError(404, "Not found.");
  if (grant.revoked_at) throw new HttpError(409, "That access is already marked as removed.");
  const [updated] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE access_grants SET revoked_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), revoked_by = ?1, " +
        "notes = COALESCE(?2, notes) WHERE id = ?3 RETURNING *",
    ).bind(data.member.email, notes, id),
    audit(env.DB, data.member.email, "revoke", "access_grant", id, notes ? { notes } : undefined),
  ]);
  return json({ grant: updated.results[0] });
});

