import { json, portal, requireAdmin } from "../../../server/http.ts";

/** GET /api/portal/audit?before=<id> (admin): the 100 most recent changes, then older pages. */
export const onRequestGet = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const before = Number(new URL(request.url).searchParams.get("before"));
  const { results } = await env.DB.prepare(
    "SELECT * FROM audit_log WHERE (?1 = 0 OR id < ?1) ORDER BY id DESC LIMIT 100",
  )
    .bind(Number.isInteger(before) && before > 0 ? before : 0)
    .all();
  return json({ entries: results });
});

