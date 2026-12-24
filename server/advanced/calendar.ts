import { CATEGORIES, KINDS, levelFor, meetingBlocked, meetingLink, MEETING_TYPES, STAGES, TASK_STATUSES, type Entry, type Level, type MeetingType, type Person } from "../../web/components/portal-advanced/calendar-rules.ts";
import { HttpError } from "./http.ts";
import type { D1Database, Member, PortalData } from "./types.ts";
import { date, email, int, oneOf, str } from "./validate.ts";

export type Levels = { departments: { department: string; level: Level }[]; people: { member_id: number; level: Level }[] };

export async function loadLevels(db: D1Database): Promise<Levels> {
  const [d, p] = await Promise.all([
    db.prepare("SELECT department, level FROM calendar_levels ORDER BY department").all<{ department: string; level: Level }>(),
    db.prepare("SELECT member_id, level FROM calendar_people").all<{ member_id: number; level: Level }>(),
  ]);
  return { departments: d.results, people: p.results };
}

export const levelOf = async (db: D1Database, member: Member) => {
  const l = await loadLevels(db);
  return levelFor(member, l.departments, l.people);
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function time(body: Record<string, unknown>, field: string): string | null {
  const s = str(body, field, { max: 5 });
  if (s === null) return null;
  if (!TIME.test(s)) throw new HttpError(400, "Times must look like 18:30.");
  return s;
}

type Fields = Pick<Entry, "title" | "kind" | "category" | "due_on" | "end_on" | "start_time" | "end_time" | "location" | "stage" | "status" | "event_id" | "department" | "owner_email" | "notes" | "meeting_type" | "meeting_url">;

/**
 * The entry as it will be saved. For a new entry `current` is null and the title, date and category are required.
 * When changing an entry, only the fields in the body change.
 */
export function readEntry(body: Record<string, unknown>, current: Fields | null): Fields {
  const has = (k: string) => !current || k in body;
  const kinds = KINDS.map((k) => k.key);
  const stages = STAGES.map((s) => s.key);
  const statuses = TASK_STATUSES.map((s) => s.key);
  const next: Fields = {
    title: has("title") ? str(body, "title", { max: 200, required: true })! : current!.title,
    kind: has("kind") ? (oneOf(body, "kind", kinds) ?? "deadline") : current!.kind,
    category: has("category") ? oneOf(body, "category", CATEGORIES, !current)! : current!.category,
    due_on: has("due_on") ? date(body, "due_on", true)! : current!.due_on,
    end_on: has("end_on") ? date(body, "end_on") : current!.end_on,
    start_time: has("start_time") ? time(body, "start_time") : current!.start_time,
    end_time: has("end_time") ? time(body, "end_time") : current!.end_time,
    location: has("location") ? str(body, "location", { max: 200 }) : current!.location,
    stage: has("stage") ? oneOf(body, "stage", stages) : current!.stage,
    status: has("status") ? oneOf(body, "status", statuses) : current!.status,
    event_id: has("event_id") ? int(body, "event_id", { min: 1, max: 1e12 }) : current!.event_id,
    department: has("department") ? str(body, "department", { max: 100 }) : current!.department,
    owner_email: has("owner_email") ? email(body, "owner_email") : current!.owner_email,
    notes: has("notes") ? str(body, "notes", { max: 2000 }) : current!.notes,
    meeting_type: has("meeting_type") ? oneOf(body, "meeting_type", MEETING_TYPES.map((m) => m.key)) : (current!.meeting_type ?? null),
    meeting_url: has("meeting_url") ? (body.meeting_url == null ? null : String(body.meeting_url)) : (current!.meeting_url ?? null),
  };
  if (next.meeting_url !== null) {
    const link = meetingLink(next.meeting_url);
    if (link === "bad") throw new HttpError(400, "The meeting link must be a full https:// link, like the one Teams gives you.");
    next.meeting_url = link;
  }
  // Only meetings have a meeting type and link. A board meeting is for the whole board; others belong to a department.
  if (next.kind === "meeting") {
    next.meeting_type = next.meeting_type ?? (next.department ? "department" : "board");
    if (next.meeting_type === "board") next.department = null;
  } else { next.meeting_type = null; next.meeting_url = null; }
  if (next.category === null) throw new HttpError(400, "Category is required.");
  if (next.end_on && next.end_on < next.due_on) throw new HttpError(400, "The last day can't be before the first day.");
  if (next.end_on === next.due_on) next.end_on = null;
  if (!next.start_time) next.end_time = null;
  if (next.start_time && next.end_time && !next.end_on && next.end_time <= next.start_time) throw new HttpError(400, "The end time must be after the start time.");
  // Only events have a planning stage; a new event starts at Planning.
  next.stage = next.kind === "event" ? (next.stage ?? "planning") : null;
  // Only tasks have a status and belong to an event; a new task starts at To do.
  next.status = next.kind === "task" ? (next.status ?? "todo") : null;
  if (next.kind !== "task") next.event_id = null;
  return next;
}

/**
 * Done goes with an event's "Done" stage and a task's "Done" status. Given what was asked (`done`, or a new stage or
 * status), returns whether the entry is now done (null = unchanged) and sets the stage or status to match.
 */
export function settleDone(next: Fields, current: Pick<Fields, "stage" | "status"> | null, asked: { done: boolean | null; stage: boolean; status: boolean }): boolean | null {
  let done = asked.done;
  if (next.kind === "event") {
    if (done === null && asked.stage) done = next.stage === "done" ? true : current?.stage === "done" ? false : null;
    if (done !== null) next.stage = done ? "done" : next.stage === "done" ? "approved" : next.stage;
  } else if (next.kind === "task") {
    if (done === null && asked.status) done = next.status === "done" ? true : current?.status === "done" ? false : null;
    if (done !== null) next.status = done ? "done" : next.status === "done" ? "todo" : next.status;
  }
  return done;
}

/** The people a body assigns, as member ids (undefined when it doesn't say). */
export function readAssignees(body: Record<string, unknown>): number[] | undefined {
  if (!("assignees" in body)) return undefined;
  const v = body.assignees;
  if (v === null) return [];
  if (!Array.isArray(v) || v.length > 25 || !v.every((x) => Number.isInteger(x) && (x as number) > 0)) throw new HttpError(400, "Assignees must be a list of board members.");
  return [...new Set(v as number[])];
}

/** Checks that every id is someone active on the board. */
export async function checkAssignees(db: D1Database, ids: number[]) {
  if (!ids.length) return;
  const found = await db.prepare(`SELECT COUNT(*) AS n FROM members WHERE active = 1 AND id IN (${ids.map((_, i) => `?${i + 1}`).join(", ")})`).bind(...ids).first<{ n: number }>();
  if ((found?.n ?? 0) !== ids.length) throw new HttpError(400, "Tasks can only be assigned to people on the board.");
}

/** Checks that a task's event exists and is an event. */
export async function checkEvent(db: D1Database, eventId: number | null) {
  if (eventId === null) return;
  const row = await db.prepare("SELECT kind FROM advanced_deadlines WHERE id = ?1 AND workflow_event_uuid IS NULL").bind(eventId).first<{ kind: string }>();
  if (row?.kind !== "event") throw new HttpError(400, "A task can only belong to an event.");
}

/** Statements that make a task's assignees exactly these people. */
export const setAssignees = (db: D1Database, entryId: number, ids: number[]) => [
  db.prepare("DELETE FROM task_assignees WHERE entry_id = ?1").bind(entryId),
  ...ids.map((m) => db.prepare("INSERT INTO task_assignees (entry_id, member_id) VALUES (?1, ?2)").bind(entryId, m)),
];

/** Who each task is assigned to, by entry id. */
export async function assigneesFor(db: D1Database, entryId?: number): Promise<Map<number, Person[]>> {
  const rows = await db
    .prepare(`SELECT a.entry_id, m.id, m.name, m.email FROM task_assignees a JOIN members m ON m.id = a.member_id ${entryId ? "WHERE a.entry_id = ?1" : ""} ORDER BY m.name`)
    .bind(...(entryId ? [entryId] : []))
    .all<Person & { entry_id: number }>();
  const out = new Map<number, Person[]>();
  for (const { entry_id, ...p } of rows.results) out.set(entry_id, [...(out.get(entry_id) ?? []), p]);
  return out;
}

/** Board meetings need an executive, department meetings that department's VP (see meetingBlocked). */
export function checkMeeting(data: PortalData, entry: Pick<Fields, "kind" | "meeting_type" | "department">) {
  if (entry.kind !== "meeting") return;
  const why = meetingBlocked(entry.meeting_type as MeetingType | null, {
    admin: data.member.role === "admin" || Boolean(data.access?.superAdmin),
    position: data.access?.position ?? null,
    department: data.member.department,
  }, entry.department);
  if (why) throw new HttpError(403, why);
}

