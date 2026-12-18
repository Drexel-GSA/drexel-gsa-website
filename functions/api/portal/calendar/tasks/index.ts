/** POST /api/portal/calendar/tasks : { event_id, title, due_on?, owner_member_id? } adds a before/after task. */
import { audit } from "../../../../../server/guard.ts";
import { json, portal, readJson } from "../../../../../server/http.ts";
import { docId } from "../../../../../server/sanity.ts";
import { notifyMember } from "../../../../../server/notify.ts";
import { date, int, str } from "../../../../../server/validate.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  const body = await readJson(request, 2_000);
  const v = {
    event_id: docId(body.event_id),
    title: str(body, "title", { max: 150, required: true }),
    due_on: date(body, "due_on"),
    owner: int(body, "owner_member_id", { min: 1, max: 1e9 }),
  };
  const [created] = await env.DB.batch([
    env.DB.prepare("INSERT INTO event_tasks (event_id, title, due_on, owner_member_id, created_by) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING *").bind(v.event_id, v.title, v.due_on, v.owner, data.member.email),
    audit(env.DB, data.member.email, "create", "event_task", null, { event_id: v.event_id, title: v.title }),
    ...(v.owner && v.owner !== data.member.id ? [notifyMember(env.DB, v.owner, data.member.email, { kind: "task", title: `New task: ${v.title}`, body: `${data.member.name} assigned it to you${v.due_on ? `, due ${v.due_on}` : ""}.`, section: "calendar" })] : []),
  ]);
  return json({ task: created.results[0] }, 201);
});
