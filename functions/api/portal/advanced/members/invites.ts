import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { mailerSetup, sendMail } from "../../../../../server/mailer.ts";

/**
 * GET /api/portal/members/invites (admin): everyone active on the roster, with when they were invited and first signed in.
 * POST (admin) { ids: number[], invited: boolean }: mark people as sent the welcome email, or take the mark back.
 *   With send: { subject, body } and portal email set up (server/mailer.ts), each person gets their own copy first,
 *   and only the people it reached are marked. Otherwise nothing is emailed: the admin sends it from their own mail.
 */
export const onRequestGet = portal(async ({ env, data }) => {
  requireAdmin(data.member);
  const { results } = await env.DB.prepare(
    "SELECT id, name, email, department, title, invited_at, first_seen_at FROM members WHERE active = 1 ORDER BY department, name",
  ).all();
  return json({ people: results, canSend: Boolean(mailerSetup(env)) });
});

export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request);
  const ids = body.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every((i) => Number.isInteger(i) && (i as number) > 0)) {
    throw new HttpError(400, "Choose who to mark, as a list of member ids.");
  }
  if (typeof body.invited !== "boolean") throw new HttpError(400, "invited must be true or false.");
  let unique = [...new Set(ids as number[])];
  const failed: string[] = [];
  if (body.invited && body.send && typeof body.send === "object") {
    const { subject, body: text } = body.send as { subject?: unknown; body?: unknown };
    if (typeof subject !== "string" || typeof text !== "string" || !subject.trim() || !text.trim() || subject.length > 200 || text.length > 20000) throw new HttpError(400, "The email needs a subject and a message.");
    if (!mailerSetup(env)) throw new HttpError(409, "Sending email from the portal isn't set up yet.");
    if (unique.length > 50) throw new HttpError(400, "Send to at most 50 people at a time.");
    const people = (await env.DB.prepare(`SELECT id, name, email FROM members WHERE active = 1 AND id IN (${unique.map((_, i) => `?${i + 1}`).join(",")})`).bind(...unique).all<{ id: number; name: string; email: string }>()).results;
    const reached: number[] = [];
    for (const p of people) {
      try { await sendMail(env, { to: p.email, subject, text }); reached.push(p.id); }
      catch (e) { failed.push(`${p.name}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    unique = reached;
    if (!unique.length) return json({ changed: 0, sent: 0, failed });
  }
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
  return json({ changed: changed.length, sent: body.send ? unique.length : 0, failed });
});
