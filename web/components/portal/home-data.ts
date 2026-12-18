/** Pure logic behind the portal home page: what needs attention, and search. No network or React here. */
import { officeToDo, type OfficeRow } from "./office-rules.ts";
import { missingFrom } from "./profile-fields.ts";
import type { Deadline, Grant, Member, TrainingData } from "./api";
import { forDepartment } from "./training-rules.ts";
import { needsDoing } from "./calendar-rules.ts";

export type Section = "home" | "calendar" | "resources" | "departments" | "team" | "training" | "manage" | "office" | "checklists" | "advisors" | "send" | "invite" | "library" | "requests" | "reports" | "calendar-control" | "votes" | "applications" | "finance" | "tools";
export type Attention = { kind: "chairs" | "access" | "office" | "checklists" | "profiles" | "overdue" | "training" | "requests"; title: string; detail: string; action: string; section: Section };
export type Hit = { kind: string; title: string; detail: string; section: Section; href?: string; hash?: string };
export type Resource = { title: string; detail: string; href?: string; section?: Section };

const list = (names: string[]) => new Intl.ListFormat("en-US", { type: "conjunction" }).format(names);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Departments, other than Executive, with no current member whose position is a chair. */
export const withoutChair = (departments: string[], members: Member[]) =>
  departments.filter((d) => d !== "Executive" && !members.some((m) => m.active && m.department === d && /\bchair\b/i.test(m.title ?? "")));

export function needsAttention(input: {
  today: string;
  departments: string[];
  members: Member[];
  openGrants: Pick<Grant, "member_id" | "member_name" | "member_active" | "system">[];
  training: Pick<TrainingData, "modules" | "matrix">;
  deadlines: (Pick<Deadline, "title" | "due_on"> & { kind?: string })[];
  newRequests: number;
  office?: Pick<OfficeRow, "status" | "member_active" | "review_on">[];
  checklists?: { kind: "joining" | "leaving"; items: { state: string }[] }[];
}): Attention[] {
  const items: Attention[] = [];
  const active = input.members.filter((m) => m.active);

  const noChair = withoutChair(input.departments, active);
  if (noChair.length) {
    items.push({ kind: "chairs", title: `${count(noChair.length, "department has", "departments have")} no chair listed`, detail: `${list(noChair)}.`, action: "See the team", section: "team" });
  }

  const former = input.openGrants.filter((g) => !g.member_active);
  const formerIds = new Set(former.map((g) => g.member_id));
  if (formerIds.size) {
    const systems = [...new Set(former.map((g) => g.system))].sort();
    items.push({ kind: "access", title: `${count(formerIds.size, "former member", "former members")} may still have access`, detail: `Confirm it is closed: ${list(systems)}.`, action: "Check access", section: "team" });
  }

  const office = officeToDo(input.office ?? [], input.today);
  if (office.waiting || office.toRemove || office.review) {
    // The most urgent part is the title; the rest goes underneath.
    const [first, ...rest] = [
      office.toRemove && [`${count(office.toRemove, "card or key", "cards or keys")} to take back`, `${count(office.toRemove, "card or key", "cards or keys")} to take back`],
      office.waiting && [`${count(office.waiting, "person is", "people are")} waiting for office access`, count(office.waiting, "request is waiting", "requests are waiting")],
      office.review && [`${count(office.review, "office access review is", "office access reviews are")} past due`, `${count(office.review, "review is", "reviews are")} past due`],
    ].filter((p): p is string[] => Boolean(p));
    const detail = rest.length ? `Also ${list(rest.map((p) => p[1]))}.` : office.toRemove ? "Ask Drexel to switch it off, or collect the key." : office.waiting ? "Ask Drexel for it, then mark it given." : "Check they still need it, or take it back.";
    items.push({ kind: "office", title: first[0], detail, action: "Open office access", section: "office" });
  }

  const behindOn = (k: "joining" | "leaving") => (input.checklists ?? []).filter((c) => c.kind === k && c.items.some((i) => i.state === "open")).length;
  const [joining, leaving] = [behindOn("joining"), behindOn("leaving")];
  if (joining || leaving) {
    const parts = [joining && count(joining, "person is still joining", "people are still joining"), leaving && `${count(leaving, "person who left has", "people who left have")} steps left`].filter((p): p is string => Boolean(p));
    items.push({ kind: "checklists", title: parts[0].replace(/^./, (c) => c.toUpperCase()), detail: parts[1] ? `And ${parts[1]}.` : leaving ? "Access to close and handover notes to collect." : "Steps on their joining checklist are still open.", action: "Open checklists", section: "checklists" });
  }

  const unfinished = active.filter((m) => missingFrom(m).length);
  if (unfinished.length) {
    const gaps = [...new Set(unfinished.flatMap(missingFrom))];
    items.push({ kind: "profiles", title: `${count(unfinished.length, "profile isn't", "profiles aren't")} finished`, detail: `Still missing: ${list(gaps)}.`, action: "Open the team", section: "team" });
  }

  const overdue = input.deadlines.filter((d) => d.due_on < input.today && needsDoing(d.kind));
  if (overdue.length) {
    items.push({ kind: "overdue", title: `${count(overdue.length, "date has", "dates have")} passed without being marked done`, detail: `${list(overdue.slice(0, 3).map((d) => d.title))}${overdue.length > 3 ? ", and more" : ""}.`, action: "Open the calendar", section: "calendar" });
  }

  const required = input.training.modules.filter((m) => m.required && m.published !== false);
  const matrix = input.training.matrix;
  if (matrix && required.length) {
    const done = new Set(matrix.completions.map((c) => `${c.member_id}:${c.module_id}`));
    const behind = matrix.members.filter((m) => required.some((r) => forDepartment(r.departments ?? null, m.department) && !done.has(`${m.id}:${r.id}`)));
    if (behind.length) items.push({ kind: "training", title: `${count(behind.length, "member has", "members have")} training to finish`, detail: "Required modules only.", action: "See progress", section: "training" });
  }

  if (input.newRequests) {
    items.push({ kind: "requests", title: `${count(input.newRequests, "new message", "new messages")} from the public request form`, detail: "Co-sponsorship requests and feedback.", action: "Read them", section: "requests" });
  }
  return items;
}

/** Every word must appear somewhere in the item. Title matches come first. */
export function search(query: string, items: Hit[], max = 12): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const matches = items.filter((i) => has(`${i.title} ${i.detail} ${i.kind}`));
  return [...matches.filter((i) => has(i.title)), ...matches.filter((i) => !has(i.title))].slice(0, max);
}

const DAY = 86_400_000;
export const daysUntil = (today: string, ymd: string) => Math.round((Date.parse(ymd) - Date.parse(today)) / DAY);
export const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd) + n * DAY).toISOString().slice(0, 10);

/** "today", "tomorrow", "in 5 days", "in 3 weeks". */
export function fromNow(today: string, ymd: string) {
  const n = daysUntil(today, ymd);
  if (n < 0) return n === -1 ? "yesterday" : `${-n} days ago`;
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  return n < 14 ? `in ${n} days` : `in ${Math.round(n / 7)} weeks`;
}

export type Flag<T> = { item: T; x: number; row: number };
/**
 * Places dates on the horizon. Each flag's label runs to the right of its pole, so a flag drops below
 * every earlier label it would touch. That way no label is covered and no pole crosses one.
 */
export function placeFlags<T extends { due_on: string }>(items: T[], opts: { today: string; days: number; width: number; labelWidth: (item: T) => number }): Flag<T>[] {
  const placed: (Flag<T> & { end: number })[] = [];
  for (const item of [...items].sort((a, b) => a.due_on.localeCompare(b.due_on))) {
    const n = daysUntil(opts.today, item.due_on);
    if (n < 0 || n > opts.days) continue;
    const x = (n / opts.days) * opts.width;
    const row = Math.max(-1, ...placed.filter((p) => p.end > x).map((p) => p.row)) + 1;
    placed.push({ item, x, row, end: x + opts.labelWidth(item) + 8 });
  }
  return placed.map(({ item, x, row }) => ({ item, x, row }));
}
