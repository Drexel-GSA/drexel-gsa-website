/** The board calendar: kinds of entry, planning stages, tasks, who may change what, and the date ranges each view shows. Shared by the browser and the server. */

export const KINDS = [
  { key: "event", label: "Event" },
  { key: "task", label: "Task" },
  { key: "deadline", label: "Deadline" },
  { key: "meeting", label: "Meeting" },
  { key: "holiday", label: "Holiday" },
] as const;
export type Kind = (typeof KINDS)[number]["key"];

/** Where an event is in its planning. Only events have a stage. */
export const STAGES = [
  { key: "idea", label: "Idea" },
  { key: "planning", label: "Planning" },
  { key: "submitted", label: "Form submitted" },
  { key: "approved", label: "Approved" },
  { key: "done", label: "Done" },
  { key: "cancelled", label: "Cancelled" },
] as const;
export type Stage = (typeof STAGES)[number]["key"];

/** Where a task is. Only tasks have a status. */
export const TASK_STATUSES = [
  { key: "todo", label: "To do" },
  { key: "doing", label: "In progress" },
  { key: "done", label: "Done" },
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number]["key"];

/** Someone a task is assigned to. */
export type Person = { id: number; name: string; email: string };

/** Kinds of meeting, and who may set each one up. */
export const MEETING_TYPES = [
  { key: "board", label: "Board meeting", text: "The whole board. Set up by the executives (President or EVP)." },
  { key: "department", label: "Department meeting", text: "One department. Set up by that department's VP." },
  { key: "individual", label: "One-on-one", text: "A meeting between a few people, set up by anyone who manages their department's dates." },
] as const;
export type MeetingType = (typeof MEETING_TYPES)[number]["key"];

export type MeetingActor = { admin: boolean; position: string | null; department: string | null };

/**
 * Who may create or change a meeting of this type, on top of their calendar level. Returns why not, or null if allowed.
 * Board meetings: executives (portal admins). Department meetings: that department's VP, or an executive.
 */
export function meetingBlocked(type: MeetingType | null, actor: MeetingActor, department: string | null): string | null {
  if (actor.admin) return null;
  if (type === "board") return "Board meetings are set up by the executives (President or EVP).";
  if (type === "department") {
    if (actor.position !== "vp") return "Department meetings are set up by the department's VP.";
    if (!same(actor.department, department)) return "You can set up meetings for your own department.";
  }
  return null;
}

/** Only real meeting links: https, a few hundred characters, no spaces. Teams links are the usual ones. */
export function meetingLink(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim();
  if (s.length > 600 || /\s/.test(s)) return "bad";
  try { const u = new URL(s); return u.protocol === "https:" ? u.href : "bad"; } catch { return "bad"; }
}
export const isTeamsLink = (url: string | null | undefined) => {
  try { const h = new URL(url ?? "").hostname; return h === "teams.microsoft.com" || h.endsWith(".teams.microsoft.com") || h === "teams.live.com"; } catch { return false; }
};

/** Start and end as local Eastern date-times ("2027-01-15T17:00:00"); an untimed meeting is all day. */
export function meetingTimes(e: Pick<Entry, "due_on" | "end_on" | "start_time" | "end_time">) {
  if (!e.start_time) return { allDay: true, start: e.due_on, end: e.end_on ?? e.due_on };
  const end = e.end_time ?? `${String(Math.min(23, Number(e.start_time.slice(0, 2)) + 1)).padStart(2, "0")}${e.start_time.slice(2)}`;
  return { allDay: false, start: `${e.due_on}T${e.start_time}:00`, end: `${e.end_on ?? e.due_on}T${end}:00` };
}

/** "Add to Outlook": opens a new event in Outlook on the web (Drexel's Microsoft 365), filled in, with the Teams link. */
export function outlookLink(e: Pick<Entry, "title" | "due_on" | "end_on" | "start_time" | "end_time" | "location" | "notes"> & { meeting_url?: string | null }) {
  const t = meetingTimes(e);
  const body = [e.meeting_url ? `Join on Teams: ${e.meeting_url}` : "", e.notes ?? "", "Added from the GSA board portal."].filter(Boolean).join("\n\n");
  const q = new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent", subject: e.title, startdt: t.start, enddt: t.end, body, location: e.location || (e.meeting_url ? "Microsoft Teams" : "") });
  if (t.allDay) q.set("allday", "true");
  return `https://outlook.office.com/calendar/0/deeplink/compose?${q}`;
}

const icsText = (v: string) => v.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
const icsLocal = (s: string) => s.replace(/[-:]/g, "");

/**
 * An invitation file for Outlook, Teams' calendar, Google or Apple Calendar, with reminders a day and 15 minutes
 * before. Times are Eastern, so they stay right for people in other time zones.
 */
export function meetingIcs(e: Pick<Entry, "id" | "title" | "due_on" | "end_on" | "start_time" | "end_time" | "location" | "notes"> & { meeting_url?: string | null }, stamp = new Date()) {
  const t = meetingTimes(e);
  const nextDay = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
  const desc = [e.meeting_url ? `Join on Teams: ${e.meeting_url}` : "", e.notes ?? ""].filter(Boolean).join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Drexel GSA//Board portal//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:gsa-meeting-${e.id}@drexelgsa`,
    `DTSTAMP:${stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    t.allDay ? `DTSTART;VALUE=DATE:${icsLocal(t.start)}` : `DTSTART;TZID=America/New_York:${icsLocal(t.start)}`,
    t.allDay ? `DTEND;VALUE=DATE:${icsLocal(nextDay(t.end))}` : `DTEND;TZID=America/New_York:${icsLocal(t.end)}`,
    `SUMMARY:${icsText(e.title)}`,
    ...(desc ? [`DESCRIPTION:${icsText(desc)}`] : []),
    ...(e.location || e.meeting_url ? [`LOCATION:${icsText(e.location || "Microsoft Teams")}`] : []),
    ...(e.meeting_url ? [`URL:${e.meeting_url}`] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P1D", `DESCRIPTION:${icsText(`Tomorrow: ${e.title}`)}`, "END:VALARM",
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", `DESCRIPTION:${icsText(`In 15 minutes: ${e.title}`)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

export const CATEGORIES = ["finance", "events", "governance", "comms", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

/** How much of the calendar someone may change. Everyone on the board can see all of it. */
export const LEVELS = [
  { key: "view", label: "View only", text: "Can see the whole calendar, but not change it." },
  { key: "own", label: "Own department", text: "Can add, change and delete their own department's dates." },
  { key: "all", label: "All dates", text: "Can add, change and delete any date, including whole-board ones." },
] as const;
export type Level = (typeof LEVELS)[number]["key"];
export const isLevel = (v: unknown): v is Level => LEVELS.some((l) => l.key === v);

export type Entry = {
  id: number;
  title: string;
  kind: Kind;
  category: Category;
  due_on: string;
  end_on: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  stage: Stage | null;
  /** Tasks only. */
  status: TaskStatus | null;
  /** Tasks only: the event the task is for. */
  event_id: number | null;
  /** Tasks only: who is doing it. */
  assignees?: Person[];
  department: string | null;
  owner_email: string | null;
  notes: string | null;
  /** Meetings only: board, department or one-on-one. */
  meeting_type?: MeetingType | null;
  /** Meetings only: the Teams (or other https) link to join. */
  meeting_url?: string | null;
  done_at: string | null;
  created_by: string;
  /** Whether the signed-in member may change it. */
  can?: boolean;
  /** Whether the signed-in member may change its status (they're assigned to it). */
  can_status?: boolean;
};

const same = (a: string | null | undefined, b: string | null | undefined) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

/**
 * Someone's level. Admins can change everything. A level set for the person comes first, then their department's.
 * A department nobody has set manages its own dates; someone with no department can only look.
 */
export function levelFor(
  member: { id: number; role: string; department: string | null },
  departments: { department: string; level: Level }[],
  people: { member_id: number; level: Level }[],
): Level {
  if (member.role === "admin") return "all";
  const mine = people.find((p) => p.member_id === member.id);
  if (mine) return mine.level;
  const dept = departments.find((d) => same(d.department, member.department));
  if (dept) return dept.level;
  return member.department ? "own" : "view";
}

/** Whether someone at this level may change a date for this department (null = the whole board). */
export const canChange = (level: Level, myDepartment: string | null, department: string | null) =>
  level === "all" || (level === "own" && same(myDepartment, department));

/** Whether this person is one of the people a task is assigned to. */
export const assignedTo = (e: Pick<Entry, "assignees">, who: { id?: number; email?: string | null }) =>
  Boolean(e.assignees?.some((p) => (who.id !== undefined && p.id === who.id) || same(p.email, who.email)));

/** What someone who is assigned a task, but can't otherwise change it, may still change. */
export const ASSIGNEE_FIELDS = ["status", "done"] as const;

// ---- dates (YYYY-MM-DD strings, read as calendar days with no time zone) ----

const DAY = 86_400_000;
const at = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const plus = (d: string, n: number) => ymd(at(d) + n * DAY);
export const weekday = (d: string) => new Date(at(d)).getUTCDay();
/** Weeks start on Sunday, as on Drexel's academic calendar. */
export const weekStart = (d: string) => plus(d, -weekday(d));
export const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
export const addMonths = (d: string, n: number) => {
  const x = new Date(at(monthStart(d)));
  x.setUTCMonth(x.getUTCMonth() + n);
  return ymd(x.getTime());
};
export const daysBetween = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);
export const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(at(d)));

export const VIEWS = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "4 weeks" },
  { key: "quarter", label: "3 months" },
  { key: "year", label: "Year" },
  { key: "list", label: "List" },
  { key: "tasks", label: "Tasks" },
] as const;
export type View = (typeof VIEWS)[number]["key"];

/** The first and last day a view shows around `anchor`, and how far Back and Next move it. */
export function range(view: View, anchor: string): { from: string; to: string; step: (d: string, dir: 1 | -1) => string } {
  switch (view) {
    case "day":
      return { from: anchor, to: anchor, step: (d, dir) => plus(d, dir) };
    case "week": {
      const from = weekStart(anchor);
      return { from, to: plus(from, 6), step: (d, dir) => plus(d, 7 * dir) };
    }
    case "month": {
      const from = weekStart(anchor);
      return { from, to: plus(from, 27), step: (d, dir) => plus(d, 28 * dir) };
    }
    case "quarter": {
      const from = monthStart(anchor);
      return { from, to: plus(addMonths(from, 3), -1), step: (d, dir) => addMonths(d, 3 * dir) };
    }
    case "year": {
      const from = `${anchor.slice(0, 4)}-01-01`;
      return { from, to: `${anchor.slice(0, 4)}-12-31`, step: (d, dir) => `${Number(d.slice(0, 4)) + dir}-01-01` };
    }
    case "list":
    case "tasks":
      return { from: "0000-01-01", to: "9999-12-31", step: (d) => d };
  }
}

/** The last day of an entry (entries can run over several days). */
export const lastDay = (e: Pick<Entry, "due_on" | "end_on">) => (e.end_on && e.end_on > e.due_on ? e.end_on : e.due_on);
export const onDay = (e: Pick<Entry, "due_on" | "end_on">, d: string) => e.due_on <= d && d <= lastDay(e);
export const overlaps = (e: Pick<Entry, "due_on" | "end_on">, from: string, to: string) => e.due_on <= to && lastDay(e) >= from;
/** Meetings and holidays just happen: they are never overdue and nobody marks them done. */
export const needsDoing = (kind: string | null | undefined) => kind !== "meeting" && kind !== "holiday";

export const finished = (e: Pick<Entry, "done_at" | "stage"> & { status?: TaskStatus | null }) => Boolean(e.done_at) || e.stage === "done" || e.stage === "cancelled" || e.status === "done";

/** How many of an event's tasks are done. */
export function taskCount(list: Entry[], eventId: number) {
  const tasks = list.filter((t) => t.kind === "task" && t.event_id === eventId);
  return { done: tasks.filter((t) => finished(t)).length, total: tasks.length, tasks };
}

/** "KC" from a name. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** "6:30 PM" from "18:30". */
export const clock = (t: string | null) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};
export const timeText = (e: Pick<Entry, "start_time" | "end_time">) => (e.start_time ? (e.end_time ? `${clock(e.start_time)}–${clock(e.end_time)}` : clock(e.start_time)) : "All day");

// ---- search, filters and sorting ----

export type Filters = {
  q: string;
  departments: string[];
  kinds: Kind[];
  stages: Stage[];
  statuses: TaskStatus[];
  categories: Category[];
  /** Show done, past and cancelled entries too. */
  showDone: boolean;
  /** Only entries I own, added, or am assigned to. */
  mine: string | null;
};
export const NO_FILTERS: Filters = { q: "", departments: [], kinds: [], stages: [], statuses: [], categories: [], showDone: false, mine: null };
export const WHOLE_BOARD = "Whole board";

/** Every word of the search must appear somewhere in the entry. */
export function matches(e: Entry, f: Filters): boolean {
  if (!f.showDone && finished(e)) return false;
  if (f.departments.length && !f.departments.some((d) => (d === WHOLE_BOARD ? !e.department : same(d, e.department)))) return false;
  if (f.kinds.length && !f.kinds.includes(e.kind)) return false;
  if (f.stages.length && !(e.stage && f.stages.includes(e.stage))) return false;
  if (f.statuses?.length && !(e.status && f.statuses.includes(e.status))) return false;
  if (f.categories.length && !f.categories.includes(e.category)) return false;
  // Mine: a task assigned to me (or that I'm the point person for); any other date I own or added.
  if (f.mine && !(e.kind === "task" ? assignedTo(e, { email: f.mine }) || same(e.owner_email, f.mine) : same(e.owner_email, f.mine) || same(e.created_by, f.mine))) return false;
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const stage = STAGES.find((s) => s.key === e.stage)?.label ?? "";
  const status = TASK_STATUSES.find((s) => s.key === e.status)?.label ?? "";
  const people = (e.assignees ?? []).map((p) => `${p.name} ${p.email}`).join(" ");
  const hay = [e.title, e.notes, e.location, e.owner_email, e.department ?? WHOLE_BOARD, e.kind, e.category, stage, status, people].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

export const SORTS = [
  { key: "date", label: "Date, soonest first" },
  { key: "date-desc", label: "Date, latest first" },
  { key: "title", label: "Title A to Z" },
  { key: "department", label: "Department" },
  { key: "stage", label: "Planning stage" },
  { key: "status", label: "Task status" },
] as const;
export type Sort = (typeof SORTS)[number]["key"];

const stageRank = (s: Stage | null) => (s ? STAGES.findIndex((x) => x.key === s) : STAGES.length);
const statusRank = (s: TaskStatus | null) => (s ? TASK_STATUSES.findIndex((x) => x.key === s) : TASK_STATUSES.length);
const byDate = (a: Entry, b: Entry) => a.due_on.localeCompare(b.due_on) || (a.start_time ?? "").localeCompare(b.start_time ?? "") || a.id - b.id;

export function sortEntries(list: Entry[], sort: Sort): Entry[] {
  const out = [...list];
  switch (sort) {
    case "date":
      return out.sort(byDate);
    case "date-desc":
      return out.sort((a, b) => byDate(b, a));
    case "title":
      return out.sort((a, b) => a.title.localeCompare(b.title) || byDate(a, b));
    case "department":
      return out.sort((a, b) => (a.department ?? "").localeCompare(b.department ?? "") || byDate(a, b));
    case "stage":
      return out.sort((a, b) => stageRank(a.stage) - stageRank(b.stage) || byDate(a, b));
    case "status":
      return out.sort((a, b) => statusRank(a.status) - statusRank(b.status) || byDate(a, b));
  }
}

/** Entries on one day, all-day ones first, then by start time. */
export const dayEntries = (list: Entry[], d: string) =>
  list.filter((e) => onDay(e, d)).sort((a, b) => Number(Boolean(a.start_time)) - Number(Boolean(b.start_time)) || (a.start_time ?? "").localeCompare(b.start_time ?? "") || a.title.localeCompare(b.title));

export type SyncReply = { connected: boolean; ran: boolean; result?: { from_notion: number; to_notion: number; added: number; deleted: number; conflicts?: number; problems: string[] } };

/** What a sync by hand did, in a few words. */
export function syncNote(r: Pick<SyncReply, "ran" | "result">): string {
  if (!r.ran || !r.result) return "Synced in the last two minutes. Try again shortly.";
  const { from_notion, to_notion, added, deleted, problems, conflicts } = r.result;
  const parts = [added && `${added} new from Notion`, from_notion && `${from_notion} updated from Notion`, to_notion && `${to_notion} sent to Notion`, deleted && `${deleted} removed`].filter(Boolean);
  const issues = problems.length ? ` ${problems.length} ${problems.length === 1 ? "problem" : "problems"}: ${problems[0]}` : "";
  return (parts.length ? `Synced: ${parts.join(", ")}.` : problems.length ? "Needs review." : "Up to date with Notion.") + (conflicts ? ` ${conflicts} conflicts retained.` : "") + issues;
}
