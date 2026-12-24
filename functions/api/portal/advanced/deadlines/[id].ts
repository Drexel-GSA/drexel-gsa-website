import { audit } from "../../../../../server/advanced/guard.ts";
import { assigneesFor, checkAssignees, checkEvent, checkMeeting, levelOf, readAssignees, readEntry, setAssignees, settleDone } from "../../../../../server/advanced/calendar.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import type { D1Database } from "../../../../../server/advanced/types.ts";
import { bool } from "../../../../../server/advanced/validate.ts";
import { later, pushEntry, trashPage } from "../../../../../server/advanced/notion-calendar.ts";
import { ASSIGNEE_FIELDS, canChange, type Entry } from "../../../../../web/components/portal-advanced/calendar-rules.ts";

async function load(db: D1Database, id: number) {
  const row = await db.prepare("SELECT * FROM advanced_deadlines WHERE id = ?1").bind(id).first<Entry>();
  if (!row) throw new HttpError(404, "Not found.");
  if ((row as Entry & {workflow_event_uuid?:string|null}).workflow_event_uuid) throw new HttpError(409,"This event workflow entry is managed in Event Plans.");
  return row;
}

const NO_RIGHTS = { view: "You can see the calendar but not change it.", own: "You can change your own department's dates. Ask an admin about this one." };

/**
 * PATCH /api/portal/deadlines/:id : change any of its fields, or { done }. Moving it to another department needs rights to both.
 * Someone a task is assigned to may change its status (or mark it done) even if their calendar level doesn't cover it.
 */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const id = idParam(ctx);
  const current = await load(env.DB, id);
  const body = await readJson(request);
  const next = readEntry(body, current);
  const assignees = next.kind === "task" ? readAssignees(body) : current.kind === "task" ? [] : undefined;
  const level = await levelOf(env.DB, data.member);
  const full = canChange(level, data.member.department, current.department) && canChange(level, data.member.department, next.department);
  if (!full) {
    const mine = current.kind === "task" && ((await assigneesFor(env.DB, id)).get(id) ?? []).some((p) => p.id === data.member.id);
    const keys = Object.keys(body);
    const onlyStatus = keys.length > 0 && keys.every((k) => (ASSIGNEE_FIELDS as readonly string[]).includes(k));
    if (!(mine && onlyStatus)) throw new HttpError(403, mine ? "You can change this task's status. Ask someone who manages the calendar to change the rest." : NO_RIGHTS[level === "view" ? "view" : "own"]);
  }
  // Changing a meeting needs the same right as setting it up, both before and after the change.
  if (full) { checkMeeting(data, current); checkMeeting(data, next); }
  if (next.event_id === id) throw new HttpError(400, "A task can't belong to itself.");
  await Promise.all([assignees ? checkAssignees(env.DB, assignees) : null, "event_id" in body ? checkEvent(env.DB, next.event_id) : null]);
  const done = settleDone(next, current, { done: bool(body, "done"), stage: "stage" in body, status: "status" in body });
  const cols = Object.keys(next) as (keyof typeof next)[];
  const n = cols.length;
  const [updated] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE advanced_deadlines SET ${cols.map((c, i) => `${c} = ?${i + 1}`).join(", ")}, updated_by = ?${n + 1}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), ` +
        `done_at = CASE WHEN ?${n + 2} IS NULL THEN done_at WHEN ?${n + 2} = 1 THEN COALESCE(done_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) ELSE NULL END, ` +
        `done_by = CASE WHEN ?${n + 2} IS NULL THEN done_by WHEN ?${n + 2} = 1 THEN COALESCE(done_by, ?${n + 1}) ELSE NULL END ` +
        `WHERE id = ?${n + 3} RETURNING *`,
    ).bind(...cols.map((c) => next[c]), data.member.email, done === null ? null : done ? 1 : 0, id),
    audit(env.DB, data.member.email, done === true ? "complete" : done === false ? "reopen" : "update", "deadline", id, { ...next, ...(assignees ? { assignees } : {}) }),
    ...(assignees ? setAssignees(env.DB, id, assignees) : []),
    // An entry that stops being an event lets go of its tasks.
    ...(current.kind === "event" && next.kind !== "event" ? [env.DB.prepare("UPDATE advanced_deadlines SET event_id = NULL WHERE event_id = ?1 AND workflow_event_uuid IS NULL").bind(id)] : []),
  ]);
  await later(ctx, env.DB, () => pushEntry(env, env.DB, id, Object.keys(body)));
  const row = updated.results[0] as Entry;
  const people = row.kind === "task" ? ((await assigneesFor(env.DB, id)).get(id) ?? []) : undefined;
  return json({ deadline: { ...row, ...(people ? { assignees: people } : {}), can: full, can_status: true } });
});

/** DELETE /api/portal/deadlines/:id : anyone whose calendar level covers its department. An event's tasks stay, unlinked. */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  const id = idParam(ctx);
  const current = await load(env.DB, id);
  const level = await levelOf(env.DB, data.member);
  if (!canChange(level, data.member.department, current.department)) throw new HttpError(403, NO_RIGHTS[level === "view" ? "view" : "own"]);
  checkMeeting(data, current);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM task_assignees WHERE entry_id = ?1").bind(id),
    env.DB.prepare("UPDATE advanced_deadlines SET event_id = NULL WHERE event_id = ?1 AND workflow_event_uuid IS NULL").bind(id),
    env.DB.prepare("DELETE FROM advanced_deadlines WHERE id = ?1").bind(id),
    audit(env.DB, data.member.email, "delete", "deadline", id, { title: current.title, due_on: current.due_on }),
  ]);
  await later(ctx, env.DB, () => trashPage(env, (current as Entry & { notion_page_id?: string | null }).notion_page_id ?? null));
  return json({ ok: true });
});
