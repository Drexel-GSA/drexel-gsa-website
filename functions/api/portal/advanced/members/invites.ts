import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";

/**
 * GET /api/portal/members/invites (admin): everyone active on the roster, with when they were invited and first signed in.
 * POST (admin) { ids: number[], invited: boolean }: mark people as sent the welcome email, or take the mark back.
 * Nothing is emailed from here: the admin sends the prepared email from their own mail.
 */
export const onRequestGet = portal(async ({ env, data }) => {
  requireAdmin(data.member);
  const { results } = await env.DB.prepare(
    "SELECT id, name, email, department, title, invited_at, first_seen_at FROM members WHERE active = 1 ORDER BY department, name",
  ).all();
  return json({ people: results });
});

export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request);
  const ids = body.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every((i) => Number.isInteger(i) && (i as number) > 0)) {
    throw new HttpError(400, "Choose who to mark, as a list of member ids.");
  }
  if (typeof body.invited !== "boolean") throw new HttpError(400, "invited must be true or false.");
  const unique = [...new Set(ids as number[])];
  const marks = unique.map((id) =>
    body.invited
      ? env.DB.prepare("UPDATE members SET invited_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1 AND active = 1").bind(id)
      : env.DB.prepare("UPDATE members SET invited_at = NULL WHERE id = ?1 AND active = 1").bind(id),
  );
  const done = await env.DB.batch(marks);
  const changed = unique.filter((_, i) => (done[i].meta?.changes ?? 0) > 0);
  if (changed.length) {
    await env.DB.batch(changed.map((id) => audit(env.DB, data.member.email, body.invited ? "invite" : "uninvite", "member", id)));
  }
  return json({ changed: changed.length });
});
