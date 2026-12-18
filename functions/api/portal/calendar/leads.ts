/**
 * POST /api/portal/calendar/leads : { event_id, member_id, lead: true|false }
 * Anyone can add or remove themselves; admins and the owning department can set anyone.
 */
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { canEditOwned, docId } from "../../../../server/sanity.ts";
import { notifyMember } from "../../../../server/notify.ts";
import { int } from "../../../../server/validate.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  const body = await readJson(request, 1_000);
  const eventId = docId(body.event_id);
  const memberId = int(body, "member_id", { min: 1, max: 1e9, required: true })!;
  if (memberId !== data.member.id) {
    const owner = await env.DB.prepare("SELECT department FROM site_owners WHERE doc_id = ?1").bind(eventId).first<{ department: string }>();
    if (!canEditOwned(data.member, owner?.department ?? null)) throw new HttpError(403, "You can add yourself. Ask the event's department or an admin to add others.");
  }
  const exists = await env.DB.prepare("SELECT id FROM members WHERE id = ?1 AND active = 1").bind(memberId).first();
  if (!exists) throw new HttpError(404, "That person isn't on the roster.");
  const stmt = body.lead === false
    ? env.DB.prepare("DELETE FROM event_leads WHERE event_id = ?1 AND member_id = ?2").bind(eventId, memberId)
    : env.DB.prepare("INSERT OR IGNORE INTO event_leads (event_id, member_id, added_by) VALUES (?1, ?2, ?3)").bind(eventId, memberId, data.member.email);
  const title = typeof body.title === "string" ? body.title.slice(0, 150) : "an event";
  await env.DB.batch([stmt, ...(body.lead !== false && memberId !== data.member.id ? [notifyMember(env.DB, memberId, data.member.email, { kind: "lead", title: `You're leading ${title}`, body: `${data.member.name} added you as a lead.`, section: "calendar" })] : []), audit(env.DB, data.member.email, body.lead === false ? "remove_lead" : "add_lead", "event_lead", memberId, { event_id: eventId })]);
  return json({ ok: true });
});
