"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, DEPARTMENTS, easternToday, type Me } from "./api";
import {
  addMonths, CATEGORIES, dayEntries, finished, fmt, initials, KINDS, lastDay, LEVELS, matches, monthStart, NO_FILTERS, overlaps, plus, range, SORTS, sortEntries, STAGES, TASK_STATUSES, taskCount, timeText, VIEWS, weekday, weekStart, WHOLE_BOARD,
  type Category, type Entry, type Filters, type Kind, type Level, type Person, type Sort, type Stage, type TaskStatus, type View,
  needsDoing, MEETING_TYPES, isTeamsLink, outlookLink, meetingIcs, type MeetingType,
  syncNote,
  type SyncReply,
} from "./calendar-rules";
import { Icon } from "./icons";
import { hue } from "./look";
import { Button, Field, inputCls, Notice, Sheet, td, th, useAction, useLoad } from "./ui";

type Board = Person & { department: string | null };
type Data = { deadlines: Entry[]; level: Level; department: string | null; me: number; people: Board[]; meetingTypes?: MeetingType[] };
/** What's open: a new entry (optionally a task for an event), or an existing one. */
type Open = { kind: "new"; on?: string; as?: Kind; event?: number } | { kind: "entry"; id: number } | null;
type Saved = { view: View; filters: Filters; sort: Sort };

const KEY = "gsa-calendar";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const stageLabel = (s: Stage | null) => STAGES.find((x) => x.key === s)?.label ?? "";
const kindLabel = (k: Kind) => KINDS.find((x) => x.key === k)?.label ?? k;
const statusLabel = (s: TaskStatus | null) => TASK_STATUSES.find((x) => x.key === s)?.label ?? "";
const STATUS_LOOK: Record<TaskStatus, string> = {
  todo: "bg-violet-100 text-violet-900",
  doing: "bg-sky-100 text-sky-900",
  done: "bg-emerald-100 text-emerald-900",
};
const KIND_MARK: Partial<Record<Kind, string>> = { deadline: "⚑ ", meeting: "◷ ", holiday: "★ " };
const taskMark = (e: Entry) => (e.status === "done" ? "☑ " : "☐ ");
const mark = (e: Entry) => (e.kind === "task" ? taskMark(e) : (KIND_MARK[e.kind] ?? ""));
const STAGE_LOOK: Record<Stage, string> = {
  idea: "bg-slate-100 text-slate-700",
  planning: "bg-sky-100 text-sky-900",
  submitted: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  done: "bg-slate-200 text-slate-700",
  cancelled: "bg-red-100 text-red-900",
};

function load(): Saved {
  const base: Saved = { view: "month", filters: NO_FILTERS, sort: "date" };
  if (typeof window === "undefined") return base;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    if (!s) return base;
    return { view: VIEWS.some((v) => v.key === s.view) ? s.view! : base.view, filters: { ...NO_FILTERS, ...s.filters, q: "" }, sort: SORTS.some((x) => x.key === s.sort) ? s.sort! : "date" };
  } catch {
    return base;
  }
}

type NotionSync = { connected: boolean; busy: boolean; note: string | null };

export function Calendar({ me }: { me: Me }) {
  const list = useLoad(() => api<Data>("/deadlines?all=1"));
  const today = easternToday();
  const [saved] = useState(load);
  const [view, setView] = useState<View>(saved.view);
  const [filters, setFilters] = useState<Filters>(saved.filters);
  const [sort, setSort] = useState<Sort>(saved.sort);
  const [anchor, setAnchor] = useState(today);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [filtering, setFiltering] = useState(false);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ view, filters: { ...filters, q: "" }, sort }));
  }, [view, filters, sort]);
  // Bring in changes made in the Notion calendar (the server does this at most every couple of minutes).
  const reload = list.reload;
  const [notion, setNotion] = useState<NotionSync>({ connected: false, busy: false, note: null });
  const askNotion = (now: boolean) =>
    api<SyncReply>(`/calendar/notion${now && me.role === "admin" ? "?now=1" : ""}`, { method: "POST" }).then((r) => {
      const changed = r.result ? r.result.from_notion + r.result.added + r.result.deleted : 0;
      if (changed > 0) reload();
      return r;
    });
  const syncNotion = () => {
    setNotion((n) => ({ ...n, busy: true, note: null }));
    askNotion(true)
      .then((r) => setNotion({ connected: r.connected, busy: false, note: syncNote(r) }))
      .catch((e: unknown) => setNotion((n) => ({ ...n, busy: false, note: `Couldn’t sync: ${e instanceof Error ? e.message : String(e)}` })));
  };
  useEffect(() => {
    askNotion(false)
      .then((r) => setNotion((n) => ({ ...n, connected: r.connected })))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // "Add a date" on Home brings people here with the form open.
  useEffect(() => {
    const add = () => setOpen({ kind: "new" });
    window.addEventListener("portal:add-date", add);
    return () => window.removeEventListener("portal:add-date", add);
  }, []);

  const level = list.data?.level ?? "view";
  const all = useMemo(() => list.data?.deadlines ?? [], [list.data]);
  const shown = useMemo(() => all.filter((e) => matches(e, filters)), [all, filters]);
  const r = range(view, anchor);
  const tasks = useMemo(() => all.filter((e) => e.kind === "task" && matches(e, { ...filters, showDone: true })), [all, filters]);
  const inView = view === "list" ? shown : view === "tasks" ? tasks.filter((t) => filters.showDone || !finished(t) || t.status === "done") : shown.filter((e) => overlaps(e, r.from, r.to));
  const departments = useMemo(() => [...new Set([...DEPARTMENTS, ...all.map((e) => e.department).filter((d): d is string => Boolean(d))])], [all]);
  const active = filters.departments.length + filters.kinds.length + filters.stages.length + filters.statuses.length + filters.categories.length + Number(filters.showDone) + Number(Boolean(filters.mine));
  const people = list.data?.people ?? [];
  const entry = open?.kind === "entry" ? all.find((e) => e.id === open.id) : undefined;
  const go = (v: View, d?: string) => (setView(v), d && setAnchor(d), setPicked(null));

  return (
    <div className="space-y-5">
      {list.error && <Notice>{list.error}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Calendar view" className="flex flex-wrap rounded-full bg-[#e9eff6] p-1">
          {VIEWS.map((v) => (
            <button key={v.key} role="tab" type="button" aria-selected={view === v.key} onClick={() => go(v.key)} className={`min-h-10 rounded-full px-4 text-[0.95rem] font-semibold transition ${view === v.key ? "bg-drexel-navy text-white shadow" : "text-drexel-navy hover:bg-white/70"}`}>
              {v.label}
            </button>
          ))}
        </div>
        {notion.connected && (
          <div className={`flex items-center gap-3 ${level === "view" ? "ml-auto" : "sm:ml-auto"}`}>
            {notion.note && <p role="status" className="text-sm text-slate-600">{notion.note}</p>}
            <Button variant="quiet" disabled={notion.busy} onClick={syncNotion}>{notion.busy ? "Syncing…" : "Sync with Notion"}</Button>
          </div>
        )}
        {level !== "view" && (
          <Button className={`${notion.connected ? "" : "ml-auto "}gap-2`} onClick={() => setOpen({ kind: "new", on: view === "day" ? anchor : undefined, as: view === "tasks" ? "task" : undefined })}><Icon name="plus" />{view === "tasks" ? "Add a task" : "Add a date"}</Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {view !== "list" && view !== "tasks" && (
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Back" onClick={() => setAnchor(r.step(anchor, -1))} className="grid size-11 place-items-center rounded-full text-drexel-navy hover:bg-[#e9eff6]"><Icon name="arrow" className="size-5 rotate-180" /></button>
            <Button variant="quiet" onClick={() => (setAnchor(today), setPicked(null))}>Today</Button>
            <button type="button" aria-label="Next" onClick={() => setAnchor(r.step(anchor, 1))} className="grid size-11 place-items-center rounded-full text-drexel-navy hover:bg-[#e9eff6]"><Icon name="arrow" className="size-5" /></button>
          </div>
        )}
        <h2 className="text-xl font-semibold text-drexel-navy sm:text-2xl" aria-live="polite">{rangeLabel(view, r.from, r.to)}</h2>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <label className="relative w-full sm:w-72">
            <span className="sr-only">Search the calendar</span>
            <Icon name="search" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-500" />
            <input type="search" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Search titles, places, notes, people" className={`${inputCls} mt-0! pl-10`} />
          </label>
          <Button variant="quiet" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}>Filters{active ? ` (${active})` : ""}</Button>
          {view === "list" && (
            <label className="flex items-center gap-2 text-sm font-semibold text-drexel-navy">
              Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`${inputCls} mt-0! w-auto`}>
                {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      {filtering && <FilterPanel filters={filters} set={setFilters} departments={departments} me={me} />}
      {view !== "tasks" && <Pipeline entries={view === "list" ? shown : inView} filters={filters} set={setFilters} />}

      {!list.data && !list.error && <p role="status" className="text-slate-600">Loading the calendar…</p>}
      {list.data && (
        <>
          {view === "day" && <DayView day={anchor} entries={inView} today={today} onOpen={(id) => setOpen({ kind: "entry", id })} />}
          {view === "week" && <WeekView from={r.from} entries={inView} today={today} onOpen={(id) => setOpen({ kind: "entry", id })} onDay={(d) => go("day", d)} />}
          {view === "month" && (
            <>
              <Grid from={r.from} weeks={4} entries={inView} today={today} picked={picked} onPick={setPicked} onOpen={(id) => setOpen({ kind: "entry", id })} />
              {picked && <Agenda day={picked} entries={dayEntries(inView, picked)} onOpen={(id) => setOpen({ kind: "entry", id })} onAdd={level !== "view" ? () => setOpen({ kind: "new", on: picked }) : undefined} />}
            </>
          )}
          {view === "quarter" && (
            <>
              <div className="grid gap-6 xl:grid-cols-3">
                {[0, 1, 2].map((i) => {
                  const m = addMonths(r.from, i);
                  return <MonthBlock key={m} month={m} entries={inView} today={today} picked={picked} onPick={setPicked} onOpen={(id) => setOpen({ kind: "entry", id })} compact />;
                })}
              </div>
              {picked && <Agenda day={picked} entries={dayEntries(inView, picked)} onOpen={(id) => setOpen({ kind: "entry", id })} onAdd={level !== "view" ? () => setOpen({ kind: "new", on: picked }) : undefined} />}
            </>
          )}
          {view === "year" && <YearView year={r.from.slice(0, 4)} entries={inView} today={today} onMonth={(m) => go("quarter", m)} onDay={(d) => go("week", d)} />}
          {view === "list" && <ListView entries={sortEntries(shown, sort)} today={today} onOpen={(id) => setOpen({ kind: "entry", id })} reload={list.reload} />}
          {view === "tasks" && <TasksView tasks={inView} all={all} today={today} me={me} filters={filters} set={setFilters} onOpen={(id) => setOpen({ kind: "entry", id })} reload={list.reload} />}
          <p className="text-sm text-slate-600">
            {inView.length} {view === "tasks" ? (inView.length === 1 ? "task" : "tasks") : inView.length === 1 ? "date" : "dates"} {view === "list" || view === "tasks" ? "match" : "in view"}
            {active || filters.q ? " with your search and filters." : "."} Your calendar level: <strong>{LEVELS.find((l) => l.key === level)?.label}</strong>
            {level === "own" && list.data.department ? ` (${list.data.department})` : ""}.
          </p>
        </>
      )}

      {open?.kind === "new" && (
        <Editor key={`new-${open.as ?? ""}-${open.event ?? ""}`} meetingTypes={list.data?.meetingTypes ?? []} level={level} me={me} departments={departments} all={all} people={people} as={open.as} forEvent={open.event}
          start={open.on ?? (view === "list" || view === "tasks" ? today : anchor < today ? today : anchor)} onClose={() => setOpen(null)} onSaved={list.reload} onOpen={(id) => setOpen({ kind: "entry", id })} onAddTask={(ev) => setOpen({ kind: "new", as: "task", event: ev.id, on: ev.due_on < today ? today : ev.due_on })} />
      )}
      {open?.kind === "entry" && entry && (entry.can
        ? <Editor key={entry.id} meetingTypes={list.data?.meetingTypes ?? []} level={level} me={me} departments={departments} all={all} people={people} entry={entry} onClose={() => setOpen(null)} onSaved={list.reload} onOpen={(id) => setOpen({ kind: "entry", id })} onAddTask={(ev) => setOpen({ kind: "new", as: "task", event: ev.id, on: ev.due_on < today ? today : ev.due_on })} />
        : <Details entry={entry} all={all} onClose={() => setOpen(null)} onOpen={(id) => setOpen({ kind: "entry", id })} reload={list.reload} />)}
    </div>
  );
}

function rangeLabel(view: View, from: string, to: string) {
  if (view === "list") return "All dates";
  if (view === "tasks") return "Tasks";
  if (view === "day") return fmt(from, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  if (view === "year") return from.slice(0, 4);
  if (view === "quarter") return `${fmt(from, { month: "long" })} – ${fmt(to, { month: "long", year: "numeric" })}`;
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${fmt(from, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) })} – ${fmt(to, { month: "short", day: "numeric", year: "numeric" })}`;
}

// ---- filters and the planning pipeline ----

function Toggle({ on, onClick, children, color }: { on: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-[0.92rem] font-semibold ring-1 transition ${on ? "bg-drexel-navy text-white ring-drexel-navy" : "bg-white text-drexel-navy ring-slate-200 hover:ring-slate-400"}`}>
      {color && <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  );
}

const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function FilterPanel({ filters, set, departments, me }: { filters: Filters; set: (f: Filters) => void; departments: string[]; me: Me }) {
  const row = (label: string, children: ReactNode) => (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <p className="w-28 shrink-0 pt-2 text-sm font-semibold text-slate-600">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
  return (
    <section aria-label="Filters" className="space-y-3 rounded-3xl bg-[#f2f5f9] p-5">
      {row("Department", [...departments, WHOLE_BOARD].map((d) => <Toggle key={d} on={filters.departments.includes(d)} color={hue(d === WHOLE_BOARD ? null : d).deep} onClick={() => set({ ...filters, departments: flip(filters.departments, d) })}>{d}</Toggle>))}
      {row("Kind", KINDS.map((k) => <Toggle key={k.key} on={filters.kinds.includes(k.key)} onClick={() => set({ ...filters, kinds: flip(filters.kinds, k.key) })}>{k.label}</Toggle>))}
      {row("Stage", STAGES.map((s) => <Toggle key={s.key} on={filters.stages.includes(s.key)} onClick={() => set({ ...filters, stages: flip(filters.stages, s.key) })}>{s.label}</Toggle>))}
      {row("Task status", TASK_STATUSES.map((s) => <Toggle key={s.key} on={filters.statuses.includes(s.key)} onClick={() => set({ ...filters, statuses: flip(filters.statuses, s.key) })}>{s.label}</Toggle>))}
      {row("Category", CATEGORIES.map((c) => <Toggle key={c} on={filters.categories.includes(c)} onClick={() => set({ ...filters, categories: flip(filters.categories, c) })}><span className="capitalize">{c}</span></Toggle>))}
      {row("Show", <>
        <Toggle on={Boolean(filters.mine)} onClick={() => set({ ...filters, mine: filters.mine ? null : me.email })}>Only mine (incl. my tasks)</Toggle>
        <Toggle on={filters.showDone} onClick={() => set({ ...filters, showDone: !filters.showDone })}>Done and cancelled too</Toggle>
        <button type="button" onClick={() => set({ ...NO_FILTERS, q: filters.q })} className="min-h-10 px-3 font-semibold text-drexel-blue hover:underline">Clear filters</button>
      </>)}
    </section>
  );
}

/** Events in view by planning stage. Click a stage to show only those events. */
function Pipeline({ entries, filters, set }: { entries: Entry[]; filters: Filters; set: (f: Filters) => void }) {
  const events = entries.filter((e) => e.kind === "event");
  if (!events.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Events by planning stage">
      <span className="text-sm font-semibold text-slate-600">Events in view</span>
      {STAGES.filter((s) => s.key !== "cancelled" || filters.showDone).map((s) => {
        const n = events.filter((e) => e.stage === s.key).length;
        if (!n && !filters.stages.includes(s.key)) return null;
        const on = filters.stages.includes(s.key);
        return (
          <button key={s.key} type="button" aria-pressed={on} onClick={() => set({ ...filters, stages: flip(filters.stages, s.key) })} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ring-2 ${STAGE_LOOK[s.key]} ${on ? "ring-drexel-navy" : "ring-transparent"}`}>
            {s.label}<span className="rounded-full bg-white/80 px-1.5">{n}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---- entries ----

function Pill({ e, onOpen, compact = false }: { e: Entry; onOpen: (id: number) => void; compact?: boolean }) {
  const h = hue(e.department);
  const gone = finished(e);
  return (
    <button
      type="button"
      onClick={(ev) => (ev.stopPropagation(), onOpen(e.id))}
      title={`${e.title} · ${timeText(e)} · ${e.department ?? WHOLE_BOARD}${e.stage ? ` · ${stageLabel(e.stage)}` : ""}${e.status ? ` · ${statusLabel(e.status)}` : ""}${e.assignees?.length ? ` · ${e.assignees.map((p) => p.name).join(", ")}` : ""}`}
      className={`block w-full truncate rounded-md border-l-4 px-1.5 text-left font-semibold hover:brightness-95 ${compact ? "py-0 text-[0.72rem] leading-5" : "py-0.5 text-[0.8rem]"} ${gone ? "opacity-55" : ""} ${e.stage === "cancelled" ? "line-through" : ""}`}
      style={{ background: h.tint, borderColor: h.deep, color: "#0b1f3a", ...(e.kind === "task" ? { borderLeftStyle: "dashed" } : {}) }}
    >
      {e.start_time && !compact ? <span className="font-normal">{timeText(e).split("–")[0]} </span> : null}
      {mark(e)}
      {e.title}
      {e.kind === "task" && e.assignees?.length && !compact ? <span className="font-normal"> · {e.assignees.map((p) => initials(p.name)).join(" ")}</span> : null}
    </button>
  );
}

function Card({ e, onOpen, showDate = false, all }: { e: Entry; onOpen: (id: number) => void; showDate?: boolean; all?: Entry[] }) {
  const h = hue(e.department);
  const progress = e.kind === "event" && all ? taskCount(all, e.id) : null;
  const event = e.kind === "task" && e.event_id && all ? all.find((x) => x.id === e.event_id) : undefined;
  return (
    <li>
      <button type="button" onClick={() => onOpen(e.id)} className={`flex w-full gap-4 rounded-2xl bg-white p-4 text-left ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md ${finished(e) ? "opacity-60" : ""}`}>
        <span aria-hidden="true" className="w-1.5 shrink-0 rounded-full" style={{ background: h.deep }} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {showDate && <span className="font-semibold text-drexel-navy">{fmt(e.due_on, { weekday: "short", month: "short", day: "numeric" })} ·</span>}
            <span className="font-semibold text-drexel-navy">{timeText(e)}</span>
            {e.end_on && <span>until {fmt(lastDay(e), { month: "short", day: "numeric" })}</span>}
            <span>· {kindLabel(e.kind)}</span>
            {e.stage && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STAGE_LOOK[e.stage]}`}>{stageLabel(e.stage)}</span>}
            {e.status && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_LOOK[e.status]}`}>{statusLabel(e.status)}</span>}
            {progress && progress.total > 0 && <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold ring-1 ring-slate-200">{progress.done} of {progress.total} tasks done</span>}
          </span>
          <span className={`mt-1 block text-lg font-semibold text-drexel-navy ${e.stage === "cancelled" ? "line-through" : ""}`}>{e.title}</span>
          <span className="mt-0.5 block text-slate-700">{[e.department ?? WHOLE_BOARD, e.location, event ? `for ${event.title}` : null].filter(Boolean).join(" · ")}</span>
          {e.kind === "task" && <Faces people={e.assignees ?? []} className="mt-2" />}
          {e.notes && <span className="mt-1 line-clamp-2 block text-sm text-slate-600">{e.notes}</span>}
        </span>
      </button>
    </li>
  );
}

// ---- views ----

function DayView({ day, entries, today, onOpen }: { day: string; entries: Entry[]; today: string; onOpen: (id: number) => void }) {
  const list = dayEntries(entries, day);
  return (
    <section aria-label={fmt(day, { weekday: "long", month: "long", day: "numeric" })} className="rounded-3xl bg-[#f2f5f9] p-5 sm:p-7">
      {day === today && <p className="mb-3 inline-block rounded-full bg-drexel-gold px-3 py-0.5 text-sm font-semibold text-drexel-navy">Today</p>}
      {list.length ? <ul className="space-y-3">{list.map((e) => <Card key={e.id} e={e} onOpen={onOpen} all={entries} />)}</ul> : <p className="text-lg text-slate-600">Nothing on the calendar this day.</p>}
    </section>
  );
}

function WeekView({ from, entries, today, onOpen, onDay }: { from: string; entries: Entry[]; today: string; onOpen: (id: number) => void; onDay: (d: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => plus(from, i));
  return (
    <ol className="grid gap-3 md:grid-cols-7">
      {days.map((d) => {
        const list = dayEntries(entries, d);
        const isToday = d === today;
        return (
          <li key={d} className={`flex min-h-40 flex-col rounded-2xl p-3 ring-1 ${isToday ? "bg-[#fff8e0] ring-drexel-gold" : weekday(d) % 6 === 0 ? "bg-[#f6f8fb] ring-slate-200" : "bg-white ring-slate-200"}`}>
            <button type="button" onClick={() => onDay(d)} className="mb-2 flex items-baseline gap-2 rounded-lg text-left hover:underline md:flex-col md:gap-0">
              <span className="text-sm font-semibold text-slate-600 uppercase">{WEEKDAYS[weekday(d)]}</span>
              <span className={`text-2xl font-semibold ${isToday ? "text-drexel-navy" : "text-slate-800"}`}>{Number(d.slice(8))}</span>
            </button>
            <div className="space-y-1.5">{list.map((e) => <Pill key={e.id} e={e} onOpen={onOpen} />)}</div>
          </li>
        );
      })}
    </ol>
  );
}

/** Weeks of days in rows of seven. Wide screens show entries in each day; phones show dots and the picked day's list below. */
function Grid({ from, weeks, entries, today, picked, onPick, onOpen, month, compact = false }: { from: string; weeks: number; entries: Entry[]; today: string; picked: string | null; onPick: (d: string | null) => void; onOpen: (id: number) => void; month?: string; compact?: boolean }) {
  const max = compact ? 2 : 3;
  return (
    <div role="grid" aria-label="Calendar" className="overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
      <div role="row" className="grid grid-cols-7 bg-[#f2f5f9]">
        {WEEKDAYS.map((w) => <span role="columnheader" key={w} className="px-2 py-2 text-center text-xs font-semibold tracking-wide text-slate-600 uppercase">{compact ? w[0] : w}</span>)}
      </div>
      {Array.from({ length: weeks }, (_, w) => (
        <div role="row" key={w} className="grid grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => {
            const d = plus(from, w * 7 + i);
            const out = month ? d.slice(0, 7) !== month.slice(0, 7) : false;
            const list = out ? [] : dayEntries(entries, d);
            const isToday = d === today;
            return (
              <div
                role="gridcell"
                key={d}
                aria-selected={picked === d}
                onClick={() => !out && onPick(picked === d ? null : d)}
                className={`relative cursor-pointer border-t border-l border-slate-100 p-1 first:border-l-0 ${compact ? "min-h-16 sm:min-h-20" : "min-h-20 sm:min-h-28"} ${out ? "cursor-default bg-slate-50/60" : picked === d ? "bg-[#e6eef7]" : i % 6 === 0 ? "bg-[#fafbfd] hover:bg-[#f2f5f9]" : "hover:bg-[#f7f9fc]"}`}
              >
                {!out && (
                  <>
                    <span className={`inline-grid h-7 min-w-7 place-items-center rounded-full px-1.5 text-sm font-semibold whitespace-nowrap ${isToday ? "bg-drexel-gold text-drexel-navy" : "text-slate-700"}`}>
                      {Number(d.slice(8)) === 1 && !compact ? fmt(d, { month: "short" }) + " 1" : Number(d.slice(8))}
                    </span>
                    <div className="mt-0.5 hidden space-y-0.5 sm:block">
                      {list.slice(0, max).map((e) => <Pill key={e.id} e={e} onOpen={onOpen} compact={compact} />)}
                      {list.length > max && <p className="px-1 text-[0.72rem] font-semibold text-drexel-blue">+{list.length - max} more</p>}
                    </div>
                    {list.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-0.5 px-1 sm:hidden" aria-label={`${list.length} ${list.length === 1 ? "date" : "dates"}`}>
                        {list.slice(0, 4).map((e) => <span key={e.id} className="size-2 rounded-full" style={{ background: hue(e.department).deep }} />)}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function MonthBlock({ month, ...rest }: { month: string; entries: Entry[]; today: string; picked: string | null; onPick: (d: string | null) => void; onOpen: (id: number) => void; compact?: boolean }) {
  const first = monthStart(month);
  const from = weekStart(first);
  const last = plus(addMonths(first, 1), -1);
  const weeks = Math.ceil((weekday(first) + Number(last.slice(8))) / 7);
  return (
    <section aria-label={fmt(first, { month: "long", year: "numeric" })}>
      <h3 className="mb-2 text-lg font-semibold text-drexel-navy">{fmt(first, { month: "long", year: "numeric" })}</h3>
      <Grid from={from} weeks={weeks} month={first} {...rest} />
    </section>
  );
}

function Agenda({ day, entries, onOpen, onAdd }: { day: string; entries: Entry[]; onOpen: (id: number) => void; onAdd?: () => void }) {
  return (
    <section aria-label={`Dates on ${fmt(day, { month: "long", day: "numeric" })}`} className="rounded-3xl bg-[#f2f5f9] p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-semibold text-drexel-navy">{fmt(day, { weekday: "long", month: "long", day: "numeric" })}</h3>
        {onAdd && <Button variant="quiet" className="gap-2" onClick={onAdd}><Icon name="plus" />Add on this day</Button>}
      </div>
      {entries.length ? <ul className="space-y-3">{entries.map((e) => <Card key={e.id} e={e} onOpen={onOpen} />)}</ul> : <p className="text-slate-600">Nothing on this day.</p>}
    </section>
  );
}

/** The whole year at a glance: each day shaded by how much is on, with the busiest department's color. */
function YearView({ year, entries, today, onMonth, onDay }: { year: string; entries: Entry[]; today: string; onMonth: (m: string) => void; onDay: (d: string) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => {
          const first = `${year}-${String(i + 1).padStart(2, "0")}-01`;
          const last = plus(addMonths(first, 1), -1);
          const inMonth = entries.filter((e) => overlaps(e, first, last));
          const events = inMonth.filter((e) => e.kind === "event").length;
          return (
            <section key={first} aria-label={fmt(first, { month: "long" })} className="rounded-3xl bg-white p-4 ring-1 ring-slate-200">
              <button type="button" onClick={() => onMonth(first)} className="flex w-full items-baseline justify-between gap-2 rounded-lg text-left hover:underline">
                <span className="text-lg font-semibold text-drexel-navy">{fmt(first, { month: "long" })}</span>
                <span className="text-sm text-slate-600">{inMonth.length ? `${events} ${events === 1 ? "event" : "events"} · ${inMonth.length - events} other` : "Open"}</span>
              </button>
              <div className="mt-3 grid grid-cols-7 gap-1 text-center">
                {WEEKDAYS.map((w) => <span key={w} aria-hidden="true" className="text-[0.65rem] font-semibold text-slate-500">{w[0]}</span>)}
                {Array.from({ length: weekday(first) }, (_, k) => <span key={`b${k}`} />)}
                {Array.from({ length: Number(last.slice(8)) }, (_, k) => {
                  const d = plus(first, k);
                  const list = dayEntries(entries, d);
                  const top = list.find((e) => e.kind === "event") ?? list[0];
                  const strong = list.length > 1;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onDay(d)}
                      aria-label={`${fmt(d, { month: "long", day: "numeric" })}: ${list.length ? list.map((e) => e.title).join(", ") : "nothing on"}`}
                      title={list.map((e) => e.title).join("\n") || undefined}
                      className={`aspect-square rounded-md text-[0.7rem] font-semibold transition hover:scale-110 ${d === today ? "ring-2 ring-drexel-gold" : ""}`}
                      style={top ? { background: strong ? hue(top.department).deep : hue(top.department).bright, color: strong ? "#fff" : "#0b1f3a" } : { background: "#f2f5f9", color: "#64748b" }}
                    >
                      {k + 1}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <p className="text-sm text-slate-600">Light days have one date, dark days have more. Colors are departments. Click a month to plan it, or a day to see its week.</p>
    </div>
  );
}

function ListView({ entries, today, onOpen, reload }: { entries: Entry[]; today: string; onOpen: (id: number) => void; reload: () => void }) {
  const act = useAction();
  if (!entries.length) return <p className="rounded-3xl bg-[#f2f5f9] p-6 text-slate-600">No dates match.</p>;
  return (
    <div className="space-y-3">
      {act.error && <Notice>{act.error}</Notice>}
      <ul className="space-y-3 md:hidden">{entries.map((e) => <Card key={e.id} e={e} onOpen={onOpen} showDate />)}</ul>
      <div className="hidden overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200 md:block">
        <table className="w-full border-collapse">
          <thead>
            <tr><th className={th}>Done</th><th className={th}>When</th><th className={th}>What</th><th className={th}>Department</th><th className={th}>Stage or status</th><th className={th}>Owner or assigned</th><th className={th}><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const overdue = !finished(e) && lastDay(e) < today && needsDoing(e.kind);
              return (
                <tr key={e.id} className={finished(e) ? "text-slate-500" : ""}>
                  <td className={td}>
                    <input type="checkbox" className="size-5 accent-drexel-blue" aria-label={`Mark "${e.title}" ${e.done_at ? "not done" : "done"}`} checked={Boolean(e.done_at)} disabled={!(e.can || e.can_status) || act.busy} onChange={(ev) => act.run(() => api(`/deadlines/${e.id}`, { method: "PATCH", body: { done: ev.target.checked } }), reload)} />
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {fmt(e.due_on, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                    {e.end_on && <> – {fmt(lastDay(e), { month: "short", day: "numeric" })}</>}
                    <br /><span className="text-sm text-slate-600">{timeText(e)}</span>
                    {overdue && <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-900">overdue</span>}
                  </td>
                  <td className={td}>
                    <span className={`font-semibold ${e.stage === "cancelled" || e.done_at ? "line-through" : ""}`}>{e.title}</span>
                    <span className="block text-sm text-slate-600">{[kindLabel(e.kind), e.category, e.location].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className={td}><span className="flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: hue(e.department).deep }} />{e.department ?? WHOLE_BOARD}</span></td>
                  <td className={td}>
                    {e.stage ? <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${STAGE_LOOK[e.stage]}`}>{stageLabel(e.stage)}</span> : e.status ? <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${STATUS_LOOK[e.status]}`}>{statusLabel(e.status)}</span> : "—"}
                  </td>
                  <td className={`${td} break-all`}>{e.kind === "task" ? (e.assignees?.length ? e.assignees.map((p) => p.name).join(", ") : "Nobody yet") : (e.owner_email ?? "—")}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    <Button variant="quiet" onClick={() => onOpen(e.id)}>{e.can ? "Edit" : "View"}</Button>
                    {e.can && (
                      <button type="button" className="ml-1 min-h-11 px-2 text-sm font-semibold text-red-800 hover:underline" onClick={() => confirm(`Delete "${e.title}"?`) && act.run(() => api(`/deadlines/${e.id}`, { method: "DELETE" }), reload)}>Delete</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- tasks ----

/** Who a task is assigned to, as initials with names for screen readers and on hover. */
function Faces({ people, className = "" }: { people: Person[]; className?: string }) {
  if (!people.length) return <span className={`block text-sm text-slate-600 ${className}`}>Not assigned yet</span>;
  return (
    <span className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {people.map((p) => (
        <span key={p.id} title={p.name} className="inline-flex items-center gap-1.5 rounded-full bg-[#e9eff6] py-0.5 pr-2.5 pl-0.5 text-sm font-semibold text-drexel-navy">
          <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-drexel-navy text-[0.65rem] text-white">{initials(p.name)}</span>
          {p.name.split(/\s+/)[0]}
          <span className="sr-only">{p.name.split(/\s+/).slice(1).join(" ")}</span>
        </span>
      ))}
    </span>
  );
}

/** To do / In progress / Done, for someone who may change a task's status. */
function StatusSwitch({ task, reload, size = "md" }: { task: Entry; reload: () => void; size?: "sm" | "md" }) {
  const act = useAction();
  return (
    <div>
      <div role="radiogroup" aria-label={`Status of "${task.title}"`} className="inline-flex rounded-full bg-[#e9eff6] p-0.5">
        {TASK_STATUSES.map((st) => (
          <button
            key={st.key}
            type="button"
            role="radio"
            aria-checked={task.status === st.key}
            disabled={act.busy}
            onClick={(ev) => (ev.stopPropagation(), task.status !== st.key && act.run(() => api(`/deadlines/${task.id}`, { method: "PATCH", body: { status: st.key } }), reload))}
            className={`rounded-full font-semibold transition ${size === "sm" ? "min-h-8 px-2.5 text-xs" : "min-h-10 px-4 text-sm"} ${task.status === st.key ? "bg-drexel-navy text-white shadow" : "text-drexel-navy hover:bg-white/70"}`}
          >
            {st.label}
          </button>
        ))}
      </div>
      {act.error && <div className="mt-2"><Notice>{act.error}</Notice></div>}
    </div>
  );
}

/** Tasks in three columns by status. Done shows the most recent few. */
function TasksView({ tasks, all, today, me, filters, set, onOpen, reload }: { tasks: Entry[]; all: Entry[]; today: string; me: Me; filters: Filters; set: (f: Filters) => void; onOpen: (id: number) => void; reload: () => void }) {
  const byDue = sortEntries(tasks, "date");
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Whose tasks" className="inline-flex rounded-full bg-[#e9eff6] p-1">
        {[{ on: !filters.mine, label: "Everyone's tasks", v: null }, { on: Boolean(filters.mine), label: "Just mine", v: me.email }].map((o) => (
          <button key={o.label} type="button" role="radio" aria-checked={o.on} onClick={() => set({ ...filters, mine: o.v })} className={`min-h-10 rounded-full px-4 text-[0.95rem] font-semibold transition ${o.on ? "bg-white text-drexel-navy shadow" : "text-drexel-navy hover:bg-white/70"}`}>{o.label}</button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {TASK_STATUSES.map((st) => {
          const col = byDue.filter((t) => t.status === st.key);
          const shown = st.key === "done" ? [...col].sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? "")).slice(0, 12) : col;
          return (
            <section key={st.key} aria-label={st.label} className="rounded-3xl bg-[#f2f5f9] p-4">
              <h3 className="mb-3 flex items-center gap-2 text-lg font-semibold text-drexel-navy">
                <span className={`rounded-full px-2.5 py-0.5 text-sm ${STATUS_LOOK[st.key]}`}>{st.label}</span>
                <span className="text-sm font-normal text-slate-600">{col.length}</span>
              </h3>
              {shown.length ? (
                <ul className="space-y-3">
                  {shown.map((t) => {
                    const event = t.event_id ? all.find((x) => x.id === t.event_id) : undefined;
                    const overdue = t.status !== "done" && t.due_on < today;
                    return (
                      <li key={t.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                        <button type="button" onClick={() => onOpen(t.id)} className="block w-full text-left">
                          <span className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                            <span className={`font-semibold ${overdue ? "text-red-800" : "text-drexel-navy"}`}>Due {fmt(t.due_on, { weekday: "short", month: "short", day: "numeric" })}</span>
                            {overdue && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-900">overdue</span>}
                            <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-full" style={{ background: hue(t.department).deep }} />{t.department ?? WHOLE_BOARD}</span>
                          </span>
                          <span className={`mt-1 block text-[1.05rem] font-semibold text-drexel-navy ${t.status === "done" ? "line-through opacity-70" : ""}`}>{t.title}</span>
                          {event && <span className="mt-0.5 block text-sm text-slate-700">For {event.title}</span>}
                        </button>
                        <Faces people={t.assignees ?? []} className="mt-2" />
                        {(t.can || t.can_status) && <div className="mt-3"><StatusSwitch task={t} reload={reload} size="sm" /></div>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-slate-600">{st.key === "todo" ? "Nothing waiting." : st.key === "doing" ? "Nothing in progress." : "Nothing done yet."}</p>
              )}
              {col.length > shown.length && <p className="mt-3 text-sm text-slate-600">Showing the {shown.length} most recent. The List view has the rest.</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** An event's tasks, with how many are done. */
function EventTasks({ event, all, onOpen, onAdd }: { event: Entry; all: Entry[]; onOpen: (id: number) => void; onAdd?: () => void }) {
  const { done, total, tasks } = taskCount(all, event.id);
  return (
    <section aria-label="Tasks for this event" className="mt-8 rounded-3xl bg-[#f2f5f9] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-drexel-navy">Tasks{total ? <span className="ml-2 text-sm font-normal text-slate-600">{done} of {total} done</span> : null}</h3>
        {onAdd && <Button variant="quiet" className="gap-2" onClick={onAdd}><Icon name="plus" />Add a task for this event</Button>}
      </div>
      {total > 0 && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white" aria-hidden="true">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.round((done / total) * 100)}%` }} />
        </div>
      )}
      {tasks.length ? (
        <ul className="mt-3 space-y-2">
          {sortEntries(tasks, "date").map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => onOpen(t.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-slate-200 hover:ring-slate-400">
                <span className={`font-semibold text-drexel-navy ${t.status === "done" ? "line-through opacity-70" : ""}`}>{taskMark(t)}{t.title}</span>
                {t.status && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_LOOK[t.status]}`}>{statusLabel(t.status)}</span>}
                <span className="text-sm text-slate-600">due {fmt(t.due_on, { month: "short", day: "numeric" })}</span>
                <span className="text-sm text-slate-600 sm:ml-auto">{t.assignees?.length ? t.assignees.map((p) => p.name).join(", ") : "Not assigned"}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-slate-600">No tasks yet. Break the event into tasks and give each one to someone.</p>
      )}
    </section>
  );
}

/** Pick the people a task is assigned to. */
function AssigneePicker({ people, picked, set }: { people: Board[]; picked: number[]; set: (ids: number[]) => void }) {
  const [q, setQ] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = people.filter((p) => words.every((w) => `${p.name} ${p.email} ${p.department ?? ""}`.toLowerCase().includes(w)));
  const chosen = picked.map((id) => people.find((p) => p.id === id)).filter((p): p is Board => Boolean(p));
  return (
    <fieldset className="sm:col-span-2">
      <legend className="text-sm font-semibold text-drexel-navy">Assigned to</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {chosen.length ? chosen.map((p) => (
          <button key={p.id} type="button" onClick={() => set(picked.filter((x) => x !== p.id))} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-drexel-navy py-1 pr-3 pl-1 text-sm font-semibold text-white" aria-label={`Remove ${p.name}`}>
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-white/20 text-[0.7rem]">{initials(p.name)}</span>{p.name}<span aria-hidden="true">×</span>
          </button>
        )) : <span className="text-sm text-slate-600">Nobody yet. Pick one or more people below.</span>}
      </div>
      <label className="mt-2 block">
        <span className="sr-only">Find someone</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find someone by name or department" className={inputCls} />
      </label>
      <ul className="mt-2 max-h-52 overflow-y-auto rounded-2xl bg-white ring-1 ring-slate-200">
        {list.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 hover:bg-[#f2f5f9]">
              <input type="checkbox" className="size-5 accent-drexel-blue" checked={picked.includes(p.id)} onChange={() => set(picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id])} />
              <span className="font-semibold text-drexel-navy">{p.name}</span>
              <span className="text-sm text-slate-600">{p.department ?? ""}</span>
            </label>
          </li>
        ))}
        {!list.length && <li className="px-3 py-3 text-slate-600">Nobody matches.</li>}
      </ul>
    </fieldset>
  );
}

// ---- reading and editing one entry ----

/** Join on Teams, add to Outlook, or download an invitation with reminders a day and 15 minutes before. */
function MeetingActions({ e }: { e: Entry }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([meetingIcs(e)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${e.title.replace(/[^\w\- ]+/g, "").trim() || "GSA meeting"}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const btn = "inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-semibold";
  return (
    <div className="rounded-2xl bg-[#f2f5f9] p-4">
      <p className="text-sm font-semibold tracking-wide text-drexel-blue uppercase">{MEETING_TYPES.find((t) => t.key === e.meeting_type)?.label ?? "Meeting"}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {e.meeting_url && <a href={e.meeting_url} target="_blank" rel="noopener noreferrer" className={`${btn} bg-drexel-navy text-white hover:bg-drexel-blue`}>{isTeamsLink(e.meeting_url) ? "Join on Teams" : "Join the meeting"}<Icon name="out" /></a>}
        <a href={outlookLink(e)} target="_blank" rel="noopener noreferrer" className={`${btn} bg-white text-drexel-navy ring-1 ring-slate-300 hover:bg-[#e6eef7]`}>Add to Outlook<Icon name="out" /></a>
        <button type="button" onClick={download} className={`${btn} bg-white text-drexel-navy ring-1 ring-slate-300 hover:bg-[#e6eef7]`}>Download invite (.ics)</button>
      </div>
      <p className="mt-2 text-sm text-slate-600">The invite reminds you a day before and 15 minutes before. Outlook and Teams share one calendar, so it shows in both.</p>
    </div>
  );
}

function Details({ entry: e, all, onClose, onOpen, reload }: { entry: Entry; all: Entry[]; onClose: () => void; onOpen: (id: number) => void; reload: () => void }) {
  const event = e.kind === "task" && e.event_id ? all.find((x) => x.id === e.event_id) : undefined;
  return (
    <Sheet label={e.title} onClose={onClose}>
      <div className="p-6 sm:p-9">
        <p className="text-sm font-semibold tracking-wide text-drexel-blue uppercase">{kindLabel(e.kind)} · {e.department ?? WHOLE_BOARD}</p>
        <h2 className="mt-1 pr-12 text-3xl font-semibold text-drexel-navy">{e.title}</h2>
        {e.kind === "task" && e.can_status && <div className="mt-5"><StatusSwitch task={e} reload={reload} /></div>}
        <dl className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-[9rem_1fr]">
          <dt className="font-semibold text-slate-600">{e.kind === "task" ? "Due" : "When"}</dt>
          <dd>{fmt(e.due_on, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}{e.end_on ? ` – ${fmt(lastDay(e), { weekday: "long", month: "long", day: "numeric" })}` : ""}{e.kind === "task" && !e.start_time ? "" : `, ${timeText(e)}`}</dd>
          {e.location && <><dt className="font-semibold text-slate-600">Where</dt><dd>{e.location}</dd></>}
          {e.stage && <><dt className="font-semibold text-slate-600">Stage</dt><dd>{stageLabel(e.stage)}</dd></>}
          {e.kind === "task" && !e.can_status && <><dt className="font-semibold text-slate-600">Status</dt><dd>{statusLabel(e.status)}</dd></>}
          {e.kind === "task" && <><dt className="font-semibold text-slate-600">Assigned to</dt><dd><Faces people={e.assignees ?? []} /></dd></>}
          {event && <><dt className="font-semibold text-slate-600">For event</dt><dd><button type="button" className="font-semibold text-drexel-blue hover:underline" onClick={() => onOpen(event.id)}>{event.title}</button>, {fmt(event.due_on, { month: "short", day: "numeric" })}</dd></>}
          <dt className="font-semibold text-slate-600">Owner</dt><dd className="break-all">{e.owner_email ?? "—"}</dd>
          {e.notes && <><dt className="font-semibold text-slate-600">Notes</dt><dd className="whitespace-pre-line">{e.notes}</dd></>}
        </dl>
        {e.kind === "meeting" && <div className="mt-6"><MeetingActions e={e} /></div>}
        {e.kind === "event" && <EventTasks event={e} all={all} onOpen={onOpen} />}
        {e.kind === "event" && <EventMoney id={e.id} />}
        <p className="mt-8 text-sm text-slate-600">
          {e.kind === "task" && e.can_status
            ? "This task is yours, so you can change its status. Ask someone who manages the calendar to change anything else."
            : `You can see this ${e.kind === "task" ? "task" : "date"} but not change it. Ask someone in ${e.department ?? "the Executive team"} or an admin.`}
        </p>
      </div>
    </Sheet>
  );
}

/** Budget lines and spending tied to this event, for people with Finance access. Nothing shows for anyone else. */
function EventMoney({ id }: { id: number }) {
  type Row = { id: number; budget: string; amount_cents?: number; expected_cents?: number | null; approved_cents?: number | null; item?: string; name?: string; status?: string };
  const d = useLoad(() => api<{ lines: Row[]; spend: Row[] }>(`/finance/event/${id}`).catch(() => ({ lines: [], spend: [] })), String(id));
  if (!d.data || (!d.data.lines.length && !d.data.spend.length)) return null;
  const dollars = (c: number | null | undefined) => (c == null ? "—" : `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`);
  const spent = d.data.spend.filter((s) => s.status === "paid" || s.status === "approved").reduce((n, s) => n + (s.amount_cents ?? 0), 0);
  return (
    <section aria-labelledby={`money-${id}`} className="mt-8 rounded-3xl bg-[#f2f5f9] p-5">
      <h3 id={`money-${id}`} className="text-xl font-semibold text-drexel-navy">Budget</h3>
      <ul className="mt-2 space-y-1 text-slate-800">
        {d.data.lines.map((l) => <li key={`l${l.id}`}>{l.budget}: <strong>{l.name}</strong>, expected {dollars(l.expected_cents)}{l.approved_cents != null ? `, approved ${dollars(l.approved_cents)}` : ""}</li>)}
        {d.data.spend.map((s) => <li key={`s${s.id}`}>{s.item}: {dollars(s.amount_cents)} ({s.status === "requested" ? "waiting for Finance" : s.status})</li>)}
      </ul>
      {d.data.spend.length > 0 && <p className="mt-2 text-sm text-slate-600">Approved or paid so far: {dollars(spent)}. Details are in Finance.</p>}
    </section>
  );
}

function Editor({ level, me, departments, all, people, entry, start, as, forEvent, meetingTypes, onClose, onSaved, onOpen, onAddTask }: {
  level: Level; me: Me; departments: string[]; all: Entry[]; people: Board[]; entry?: Entry; start?: string; as?: Kind; forEvent?: number; meetingTypes: MeetingType[];
  onClose: () => void; onSaved: () => void; onOpen: (id: number) => void; onAddTask: (event: Entry) => void;
}) {
  const act = useAction();
  const parent = forEvent ? all.find((x) => x.id === forEvent) : undefined;
  const [kind, setKind] = useState<Kind>(entry?.kind ?? as ?? "event");
  const [allDay, setAllDay] = useState(!entry?.start_time);
  const [dirty, setDirty] = useState(false);
  const [assignees, setAssignees] = useState<number[]>(entry?.assignees?.map((p) => p.id) ?? []);
  // Meetings: which kind (only the ones this person may set up are offered) and the Teams link.
  const offered = MEETING_TYPES.filter((t) => meetingTypes.includes(t.key) || t.key === entry?.meeting_type);
  const [meetingType, setMeetingType] = useState<MeetingType | null>(entry?.meeting_type ?? offered[0]?.key ?? null);
  // People who manage only their own department add dates for it; "all" can also add whole-board dates.
  const choices = level === "all" ? [null, ...departments] : [me.department];
  const firstChoice = entry ? entry.department : parent && choices.includes(parent.department) ? parent.department : level === "all" ? null : me.department;
  const events = useMemo(() => sortEntries(all.filter((x) => x.kind === "event" && (x.id === (entry?.event_id ?? forEvent) || !finished(x))), "date"), [all, entry, forEvent]);
  const noun = kind === "task" ? "task" : "date";

  const save = (form: HTMLFormElement) => {
    const f = new FormData(form);
    const v = (k: string) => String(f.get(k) ?? "").trim() || null;
    const body: Record<string, unknown> = {
      title: v("title"),
      kind,
      category: v("category"),
      stage: kind === "event" ? v("stage") : null,
      department: v("department"),
      due_on: v("due_on"),
      end_on: kind === "task" ? null : v("end_on"),
      start_time: allDay || kind === "task" ? null : v("start_time"),
      end_time: allDay || kind === "task" ? null : v("end_time"),
      location: v("location"),
      owner_email: v("owner_email"),
      notes: v("notes"),
    };
    if (kind === "meeting") Object.assign(body, { meeting_type: meetingType, meeting_url: v("meeting_url"), ...(meetingType === "board" ? { department: null } : {}) });
    if (kind === "task") Object.assign(body, { status: v("status"), event_id: v("event_id") ? Number(v("event_id")) : null, assignees });
    act.run(() => api(entry ? `/deadlines/${entry.id}` : "/deadlines", { method: entry ? "PATCH" : "POST", body }), () => (setDirty(false), onSaved(), onClose()));
  };
  const heading = entry ? `Change a ${noun}` : kind === "task" ? (parent ? `Add a task for ${parent.title}` : "Add a task") : "Add a date";

  return (
    <Sheet label={heading} onClose={onClose} guard={() => !dirty || confirm("Leave without saving?")}>
      <form className="p-6 sm:p-9" onChange={() => setDirty(true)} onSubmit={(e) => (e.preventDefault(), save(e.currentTarget))}>
        <p className="text-sm font-semibold tracking-wide text-drexel-blue uppercase">{heading}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="What" className="sm:col-span-2"><input id="new-date-title" name="title" required maxLength={200} autoFocus defaultValue={entry?.title} placeholder={kind === "task" ? "For example: Book the DJ" : "For example: Winter Grad Chill"} className={inputCls} /></Field>
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold text-drexel-navy">Kind</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {KINDS.map((k) => <Toggle key={k.key} on={kind === k.key} onClick={() => (setKind(k.key), setDirty(true))}>{k.label}</Toggle>)}
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              {kind === "task" ? "A piece of work with a due date, given to one or more people. It can belong to an event." : kind === "event" ? "Something happening, with planning stages. Break it into tasks once it's saved." : kind === "meeting" ? "A meeting at a set time." : kind === "holiday" ? "A day off, such as a federal holiday. Nothing to do or mark done." : "Something due on a day, like a form or a report."}
            </p>
          </fieldset>
          {kind === "meeting" && (
            <>
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 font-semibold text-drexel-navy">Kind of meeting</legend>
                {offered.length ? (
                  <div className="flex flex-wrap gap-2">{offered.map((t) => <Toggle key={t.key} on={meetingType === t.key} onClick={() => (setMeetingType(t.key), setDirty(true))}>{t.label}</Toggle>)}</div>
                ) : <p className="text-slate-700">You can&apos;t set up meetings. Department meetings are set up by the VP, board meetings by the executives.</p>}
                {meetingType && <p className="mt-2 text-sm text-slate-600">{MEETING_TYPES.find((t) => t.key === meetingType)?.text}</p>}
              </fieldset>
              <Field label="Teams link (optional)" className="sm:col-span-2">
                <input name="meeting_url" type="url" maxLength={600} defaultValue={entry?.meeting_url ?? ""} placeholder="https://teams.microsoft.com/l/meetup-join/..." className={inputCls} />
                <span className="mt-1 block text-sm text-slate-600">In Teams: Calendar → New meeting → save it, then copy the link from the meeting and paste it here.</span>
              </Field>
            </>
          )}
          {kind === "event" && (
            <Field label="Planning stage">
              <select name="stage" defaultValue={entry?.stage ?? "planning"} className={inputCls}>{STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            </Field>
          )}
          {kind === "task" && (
            <>
              <Field label="Status">
                <select name="status" defaultValue={entry?.status ?? "todo"} className={inputCls}>{TASK_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
              </Field>
              <Field label="For event (optional)">
                <select name="event_id" defaultValue={String(entry?.event_id ?? forEvent ?? "")} className={inputCls}>
                  <option value="">Not for an event</option>
                  {events.filter((x) => x.id !== entry?.id).map((x) => <option key={x.id} value={x.id}>{x.title} · {fmt(x.due_on, { month: "short", day: "numeric" })}</option>)}
                </select>
              </Field>
              <AssigneePicker people={people} picked={assignees} set={(ids) => (setAssignees(ids), setDirty(true))} />
            </>
          )}
          <Field label="Category">
            <select name="category" defaultValue={entry?.category ?? (kind === "event" || parent ? "events" : "other")} className={`${inputCls} capitalize`}>{CATEGORIES.map((c: Category) => <option key={c} value={c}>{c}</option>)}</select>
          </Field>
          {!(kind === "meeting" && meetingType === "board") && <Field label="Department">
            <select name="department" defaultValue={firstChoice ?? ""} className={inputCls} disabled={choices.length === 1 && !entry}>
              {(entry && !choices.includes(entry.department) ? [entry.department, ...choices] : choices).map((d) => <option key={d ?? ""} value={d ?? ""}>{d ?? WHOLE_BOARD}</option>)}
            </select>
            {choices.length === 1 && !entry && <input type="hidden" name="department" value={me.department ?? ""} />}
          </Field>}
          <Field label={kind === "task" ? "Due" : "First day"}><input name="due_on" type="date" required defaultValue={entry?.due_on ?? start} className={inputCls} /></Field>
          {kind !== "task" && <Field label="Last day (if it runs over several days)"><input name="end_on" type="date" defaultValue={entry?.end_on ?? ""} className={inputCls} /></Field>}
          {kind !== "task" && (
            <label className="flex items-center gap-2 font-semibold text-drexel-navy sm:col-span-2"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-5 accent-drexel-blue" />All day</label>
          )}
          {kind !== "task" && !allDay && (
            <>
              <Field label="Starts"><input name="start_time" type="time" required defaultValue={entry?.start_time ?? "17:00"} className={inputCls} /></Field>
              <Field label="Ends (optional)"><input name="end_time" type="time" defaultValue={entry?.end_time ?? ""} className={inputCls} /></Field>
            </>
          )}
          {kind !== "task" && <Field label="Where (optional)"><input name="location" maxLength={200} defaultValue={entry?.location ?? ""} placeholder="For example: GSA lounge" className={inputCls} /></Field>}
          <Field label={kind === "task" ? "Point person (Drexel email, optional)" : "Owner (Drexel email, optional)"}><input name="owner_email" type="email" defaultValue={entry?.owner_email ?? ""} className={inputCls} /></Field>
          <Field label="Notes (optional)" className="sm:col-span-2"><textarea name="notes" rows={3} maxLength={2000} defaultValue={entry?.notes ?? ""} className={inputCls} /></Field>
        </div>
        {entry?.kind === "meeting" && <div className="mt-6"><MeetingActions e={entry} /></div>}
        {act.error && <div className="mt-4"><Notice>{act.error}</Notice></div>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="submit" disabled={act.busy}>{entry ? "Save changes" : kind === "task" ? "Add the task" : "Add to the calendar"}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          {entry && (
            <Button variant="danger" className="ml-auto" disabled={act.busy} onClick={() => confirm(`Delete "${entry.title}"?${entry.kind === "event" && taskCount(all, entry.id).total ? " Its tasks will stay, no longer linked to it." : ""}`) && act.run(() => api(`/deadlines/${entry.id}`, { method: "DELETE" }), () => (onSaved(), onClose()))}>Delete</Button>
          )}
        </div>
        {entry?.kind === "event" && kind === "event" && <EventTasks event={entry} all={all} onOpen={(id) => (!dirty || confirm("Leave without saving?")) && onOpen(id)} onAdd={() => (!dirty || confirm("Leave without saving?")) && onAddTask(entry)} />}
      </form>
    </Sheet>
  );
}
