import { audit } from "../../../../../server/advanced/guard.ts";
import { assigneesFor, checkAssignees, checkEvent, checkMeeting, levelOf, readAssignees, readEntry, setAssignees } from "../../../../../server/advanced/calendar.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { later, pushEntry } from "../../../../../server/advanced/notion-calendar.ts";
import { assignedTo, canChange, CATEGORIES, meetingBlocked, MEETING_TYPES, type Entry, type Person } from "../../../../../web/components/portal-advanced/calendar-rules.ts";

export { CATEGORIES };

/**
 * GET /api/portal/deadlines : what's still ahead, soonest first (done and cancelled left out), for Home and search.
 * ?all=1 : everything, for the calendar views and filters. Each entry says whether you may change it, and tasks say
 * who they're assigned to. `people` is who tasks can be assigned to.
 */
export const onRequestGet = portal(async ({ env, request, data }) => {
  const all = new URL(request.url).searchParams.get("all") === "1" || new URL(request.url).searchParams.get("include_done") === "1";
  const [level, rows, assigned, people] = await Promise.all([
    levelOf(env.DB, data.member),
    env.DB.prepare(
      `SELECT * FROM advanced_deadlines ${all ? "" : "WHERE done_at IS NULL AND (stage IS NULL OR stage <> 'cancelled')"} ORDER BY due_on, start_time, id LIMIT 5000`,
    ).all<Entry>(),
    assigneesFor(env.DB),
    env.DB.prepare("SELECT id, name, email, department FROM members WHERE active = 1 ORDER BY name").all<Person & { department: string | null }>(),
  ]);
  const me = { id: data.member.id, email: data.member.email };
  const deadlines = rows.results.map(({ notion_hash: _h, ...d }: Entry & { notion_hash?: unknown; workflow_event_uuid?:string|null }) => {
    const entry = d.kind === "task" ? { ...d, assignees: assigned.get(d.id) ?? [] } : d;
    const can = !d.workflow_event_uuid && canChange(level, data.member.department, d.department);
    return { ...entry, can, can_status: !d.workflow_event_uuid && (can || (d.kind === "task" && assignedTo(entry, me))) };
  });
  // Which kinds of meeting this person may set up (board: executives; department: that department's VP).
  const actor = { admin: data.member.role === "admin" || Boolean(data.access?.superAdmin), position: data.access?.position ?? null, department: data.member.department };
  const meetingTypes = level === "view" ? [] : MEETING_TYPES.map((t) => t.key).filter((t) => !meetingBlocked(t, actor, t === "board" ? null : data.member.department));
  return json({ deadlines, categories: CATEGORIES, level, department: data.member.department, me: data.member.id, people: people.results, meetingTypes });
});

/** POST /api/portal/deadlines : add an entry, if your level lets you add one for that department. Tasks take { assignees: [member ids] }. */
export const onRequestPost = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const body = await readJson(request);
  const values = readEntry(body, null);
  const assignees = values.kind === "task" ? (readAssignees(body) ?? []) : [];
  const level = await levelOf(env.DB, data.member);
  if (!canChange(level, data.member.department, values.department)) {
    throw new HttpError(403, level === "own" ? "You can add dates for your own department. Ask an admin to add this one, or to change your calendar level." : "You can see the calendar but not change it. Ask an admin if you need to.");
  }
  checkMeeting(data, values);
  await Promise.all([checkAssignees(env.DB, assignees), checkEvent(env.DB, values.event_id)]);
  const cols = Object.keys(values) as (keyof typeof values)[];
  const [created] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO advanced_deadlines (${cols.join(", ")}, created_by, updated_by, updated_at, done_at, done_by) VALUES (${cols.map((_, i) => `?${i + 1}`).join(", ")}, ?${cols.length + 1}, ?${cols.length + 1}, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), ` +
        `CASE WHEN ?${cols.length + 2} = 1 THEN strftime('%Y-%m-%dT%H:%M:%SZ', 'now') END, CASE WHEN ?${cols.length + 2} = 1 THEN ?${cols.length + 1} END) RETURNING *`,
    ).bind(...cols.map((c) => values[c]), data.member.email, values.status === "done" || values.stage === "done" ? 1 : 0),
    audit(env.DB, data.member.email, "create", "deadline", null, { ...values, ...(values.kind === "task" ? { assignees } : {}) }),
  ]);
  const entry = created.results[0] as Entry;
  if (assignees.length) await env.DB.batch(setAssignees(env.DB, entry.id, assignees));
  await later(ctx, env.DB, () => pushEntry(env, env.DB, entry.id));
  const people = (await assigneesFor(env.DB, entry.id)).get(entry.id) ?? [];
  return json({ deadline: { ...entry, ...(entry.kind === "task" ? { assignees: people } : {}), can: true, can_status: true } }, 201);
});
