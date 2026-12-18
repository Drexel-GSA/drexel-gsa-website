import { CATEGORIES, KINDS, levelFor, STAGES, type Entry, type Level } from "../web/components/portal/calendar-rules.ts";
import { HttpError } from "./http.ts";
import type { D1Database, Member } from "./types.ts";
import { date, email, oneOf, str } from "./validate.ts";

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

type Fields = Pick<Entry, "title" | "kind" | "category" | "due_on" | "end_on" | "start_time" | "end_time" | "location" | "stage" | "department" | "owner_email" | "notes">;

/**
 * The entry as it will be saved. For a new entry `current` is null and the title, date and category are required.
 * When changing an entry, only the fields in the body change.
 */
export function readEntry(body: Record<string, unknown>, current: Fields | null): Fields {
  const has = (k: string) => !current || k in body;
  const kinds = KINDS.map((k) => k.key);
  const stages = STAGES.map((s) => s.key);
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
    department: has("department") ? str(body, "department", { max: 100 }) : current!.department,
    owner_email: has("owner_email") ? email(body, "owner_email") : current!.owner_email,
    notes: has("notes") ? str(body, "notes", { max: 2000 }) : current!.notes,
  };
  if (next.category === null) throw new HttpError(400, "Category is required.");
  if (next.end_on && next.end_on < next.due_on) throw new HttpError(400, "The last day can't be before the first day.");
  if (next.end_on === next.due_on) next.end_on = null;
  if (!next.start_time) next.end_time = null;
  if (next.start_time && next.end_time && !next.end_on && next.end_time <= next.start_time) throw new HttpError(400, "The end time must be after the start time.");
  // Only events have a planning stage; a new event starts at Planning.
  next.stage = next.kind === "event" ? (next.stage ?? "planning") : null;
  return next;
}
