"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, DEPARTMENTS, easternToday, type Me } from "./api";
import {
  addMonths, CATEGORIES, dayEntries, finished, fmt, KINDS, lastDay, LEVELS, matches, monthStart, NO_FILTERS, overlaps, plus, range, SORTS, sortEntries, STAGES, timeText, VIEWS, weekday, weekStart, WHOLE_BOARD,
  type Category, type Entry, type Filters, type Kind, type Level, type Sort, type Stage, type View,
} from "./calendar-rules";
import { Icon } from "./icons";
import { hue } from "./look";
import { Button, Field, inputCls, Notice, Sheet, td, th, useAction, useLoad } from "./ui";

type Data = { deadlines: Entry[]; level: Level; department: string | null };
type Open = { kind: "new"; on?: string } | { kind: "entry"; id: number } | null;
type Saved = { view: View; filters: Filters; sort: Sort };

const KEY = "gsa-calendar";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const stageLabel = (s: Stage | null) => STAGES.find((x) => x.key === s)?.label ?? "";
const kindLabel = (k: Kind) => KINDS.find((x) => x.key === k)?.label ?? k;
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
  useEffect(() => {
    api<{ ran: boolean; result?: { from_notion: number; added: number; deleted: number } }>("/calendar/notion", { method: "POST" })
      .then((r) => r.ran && r.result && r.result.from_notion + r.result.added + r.result.deleted > 0 && reload())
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
  const inView = view === "list" ? shown : shown.filter((e) => overlaps(e, r.from, r.to));
  const departments = useMemo(() => [...new Set([...DEPARTMENTS, ...all.map((e) => e.department).filter((d): d is string => Boolean(d))])], [all]);
  const active = filters.departments.length + filters.kinds.length + filters.stages.length + filters.categories.length + Number(filters.showDone) + Number(Boolean(filters.mine));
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
        {level !== "view" && (
          <Button className="ml-auto gap-2" onClick={() => setOpen({ kind: "new", on: view === "day" ? anchor : undefined })}><Icon name="plus" />Add a date</Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {view !== "list" && (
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
      <Pipeline entries={view === "list" ? shown : inView} filters={filters} set={setFilters} />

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
          <p className="text-sm text-slate-600">
            {inView.length} {inView.length === 1 ? "date" : "dates"} {view === "list" ? "match" : "in view"}
            {active || filters.q ? " with your search and filters." : "."} Your calendar level: <strong>{LEVELS.find((l) => l.key === level)?.label}</strong>
            {level === "own" && list.data.department ? ` (${list.data.department})` : ""}.
          </p>
        </>
      )}

      {open?.kind === "new" && <Editor level={level} me={me} departments={departments} start={open.on ?? (view === "list" ? today : anchor < today ? today : anchor)} onClose={() => setOpen(null)} onSaved={list.reload} />}
      {open?.kind === "entry" && entry && (entry.can ? <Editor level={level} me={me} departments={departments} entry={entry} onClose={() => setOpen(null)} onSaved={list.reload} /> : <Details entry={entry} onClose={() => setOpen(null)} />)}
    </div>
  );
}

function rangeLabel(view: View, from: string, to: string) {
  if (view === "list") return "All dates";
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
      {row("Category", CATEGORIES.map((c) => <Toggle key={c} on={filters.categories.includes(c)} onClick={() => set({ ...filters, categories: flip(filters.categories, c) })}><span className="capitalize">{c}</span></Toggle>))}
      {row("Show", <>
        <Toggle on={Boolean(filters.mine)} onClick={() => set({ ...filters, mine: filters.mine ? null : me.email })}>Only mine</Toggle>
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
      title={`${e.title} · ${timeText(e)} · ${e.department ?? WHOLE_BOARD}${e.stage ? ` · ${stageLabel(e.stage)}` : ""}`}
      className={`block w-full truncate rounded-md border-l-4 px-1.5 text-left font-semibold hover:brightness-95 ${compact ? "py-0 text-[0.72rem] leading-5" : "py-0.5 text-[0.8rem]"} ${gone ? "opacity-55" : ""} ${e.stage === "cancelled" ? "line-through" : ""}`}
      style={{ background: h.tint, borderColor: h.deep, color: "#0b1f3a" }}
    >
      {e.start_time && !compact ? <span className="font-normal">{timeText(e).split("–")[0]} </span> : null}
      {e.kind === "deadline" ? "⚑ " : e.kind === "meeting" ? "◷ " : ""}
      {e.title}
    </button>
  );
}

function Card({ e, onOpen, showDate = false }: { e: Entry; onOpen: (id: number) => void; showDate?: boolean }) {
  const h = hue(e.department);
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
          </span>
          <span className={`mt-1 block text-lg font-semibold text-drexel-navy ${e.stage === "cancelled" ? "line-through" : ""}`}>{e.title}</span>
          <span className="mt-0.5 block text-slate-700">{[e.department ?? WHOLE_BOARD, e.location].filter(Boolean).join(" · ")}</span>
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
      {list.length ? <ul className="space-y-3">{list.map((e) => <Card key={e.id} e={e} onOpen={onOpen} />)}</ul> : <p className="text-lg text-slate-600">Nothing on the calendar this day.</p>}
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
            <tr><th className={th}>Done</th><th className={th}>When</th><th className={th}>What</th><th className={th}>Department</th><th className={th}>Stage</th><th className={th}>Owner</th><th className={th}><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const overdue = !finished(e) && lastDay(e) < today && e.kind !== "meeting";
              return (
                <tr key={e.id} className={finished(e) ? "text-slate-500" : ""}>
                  <td className={td}>
                    <input type="checkbox" className="size-5 accent-drexel-blue" aria-label={`Mark "${e.title}" ${e.done_at ? "not done" : "done"}`} checked={Boolean(e.done_at)} disabled={!e.can || act.busy} onChange={(ev) => act.run(() => api(`/deadlines/${e.id}`, { method: "PATCH", body: { done: ev.target.checked } }), reload)} />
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
                  <td className={td}>{e.stage ? <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${STAGE_LOOK[e.stage]}`}>{stageLabel(e.stage)}</span> : "—"}</td>
                  <td className={`${td} break-all`}>{e.owner_email ?? "—"}</td>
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

// ---- reading and editing one entry ----

function Details({ entry: e, onClose }: { entry: Entry; onClose: () => void }) {
  return (
    <Sheet label={e.title} onClose={onClose}>
      <div className="p-6 sm:p-9">
        <p className="text-sm font-semibold tracking-wide text-drexel-blue uppercase">{kindLabel(e.kind)} · {e.department ?? WHOLE_BOARD}</p>
        <h2 className="mt-1 pr-12 text-3xl font-semibold text-drexel-navy">{e.title}</h2>
        <dl className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-[9rem_1fr]">
          <dt className="font-semibold text-slate-600">When</dt>
          <dd>{fmt(e.due_on, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}{e.end_on ? ` – ${fmt(lastDay(e), { weekday: "long", month: "long", day: "numeric" })}` : ""}, {timeText(e)}</dd>
          {e.location && <><dt className="font-semibold text-slate-600">Where</dt><dd>{e.location}</dd></>}
          {e.stage && <><dt className="font-semibold text-slate-600">Stage</dt><dd>{stageLabel(e.stage)}</dd></>}
          <dt className="font-semibold text-slate-600">Owner</dt><dd className="break-all">{e.owner_email ?? "—"}</dd>
          {e.notes && <><dt className="font-semibold text-slate-600">Notes</dt><dd className="whitespace-pre-line">{e.notes}</dd></>}
        </dl>
        <p className="mt-8 text-sm text-slate-600">You can see this date but not change it. Ask someone in {e.department ?? "the Executive team"} or an admin.</p>
      </div>
    </Sheet>
  );
}

function Editor({ level, me, departments, entry, start, onClose, onSaved }: { level: Level; me: Me; departments: string[]; entry?: Entry; start?: string; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [kind, setKind] = useState<Kind>(entry?.kind ?? "event");
  const [allDay, setAllDay] = useState(!entry?.start_time);
  const [dirty, setDirty] = useState(false);
  // People who manage only their own department add dates for it; "all" can also add whole-board dates.
  const choices = level === "all" ? [null, ...departments] : [me.department];
  const firstChoice = entry ? entry.department : level === "all" ? null : me.department;

  const save = (form: HTMLFormElement) => {
    const f = new FormData(form);
    const v = (k: string) => String(f.get(k) ?? "").trim() || null;
    const body = {
      title: v("title"),
      kind,
      category: v("category"),
      stage: kind === "event" ? v("stage") : null,
      department: v("department"),
      due_on: v("due_on"),
      end_on: v("end_on"),
      start_time: allDay ? null : v("start_time"),
      end_time: allDay ? null : v("end_time"),
      location: v("location"),
      owner_email: v("owner_email"),
      notes: v("notes"),
    };
    act.run(() => api(entry ? `/deadlines/${entry.id}` : "/deadlines", { method: entry ? "PATCH" : "POST", body }), () => (setDirty(false), onSaved(), onClose()));
  };

  return (
    <Sheet label={entry ? "Change a date" : "Add a date"} onClose={onClose} guard={() => !dirty || confirm("Leave without saving?")}>
      <form className="p-6 sm:p-9" onChange={() => setDirty(true)} onSubmit={(e) => (e.preventDefault(), save(e.currentTarget))}>
        <p className="text-sm font-semibold tracking-wide text-drexel-blue uppercase">{entry ? "Change a date" : "Add a date"}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="What" className="sm:col-span-2"><input id="new-date-title" name="title" required maxLength={200} autoFocus defaultValue={entry?.title} placeholder="For example: Winter Grad Chill" className={inputCls} /></Field>
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold text-drexel-navy">Kind</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {KINDS.map((k) => <Toggle key={k.key} on={kind === k.key} onClick={() => (setKind(k.key), setDirty(true))}>{k.label}</Toggle>)}
            </div>
          </fieldset>
          {kind === "event" && (
            <Field label="Planning stage">
              <select name="stage" defaultValue={entry?.stage ?? "planning"} className={inputCls}>{STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            </Field>
          )}
          <Field label="Category">
            <select name="category" defaultValue={entry?.category ?? (kind === "event" ? "events" : "other")} className={`${inputCls} capitalize`}>{CATEGORIES.map((c: Category) => <option key={c} value={c}>{c}</option>)}</select>
          </Field>
          <Field label="Department">
            <select name="department" defaultValue={firstChoice ?? ""} className={inputCls} disabled={choices.length === 1 && !entry}>
              {(entry && !choices.includes(entry.department) ? [entry.department, ...choices] : choices).map((d) => <option key={d ?? ""} value={d ?? ""}>{d ?? WHOLE_BOARD}</option>)}
            </select>
            {choices.length === 1 && !entry && <input type="hidden" name="department" value={me.department ?? ""} />}
          </Field>
          <Field label="First day"><input name="due_on" type="date" required defaultValue={entry?.due_on ?? start} className={inputCls} /></Field>
          <Field label="Last day (if it runs over several days)"><input name="end_on" type="date" defaultValue={entry?.end_on ?? ""} className={inputCls} /></Field>
          <label className="flex items-center gap-2 font-semibold text-drexel-navy sm:col-span-2"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-5 accent-drexel-blue" />All day</label>
          {!allDay && (
            <>
              <Field label="Starts"><input name="start_time" type="time" required defaultValue={entry?.start_time ?? "17:00"} className={inputCls} /></Field>
              <Field label="Ends (optional)"><input name="end_time" type="time" defaultValue={entry?.end_time ?? ""} className={inputCls} /></Field>
            </>
          )}
          <Field label="Where (optional)"><input name="location" maxLength={200} defaultValue={entry?.location ?? ""} placeholder="For example: GSA lounge" className={inputCls} /></Field>
          <Field label="Owner (Drexel email, optional)"><input name="owner_email" type="email" defaultValue={entry?.owner_email ?? ""} className={inputCls} /></Field>
          <Field label="Notes (optional)" className="sm:col-span-2"><textarea name="notes" rows={3} maxLength={2000} defaultValue={entry?.notes ?? ""} className={inputCls} /></Field>
        </div>
        {act.error && <div className="mt-4"><Notice>{act.error}</Notice></div>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="submit" disabled={act.busy}>{entry ? "Save changes" : "Add to the calendar"}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          {entry && (
            <Button variant="danger" className="ml-auto" disabled={act.busy} onClick={() => confirm(`Delete "${entry.title}"?`) && act.run(() => api(`/deadlines/${entry.id}`, { method: "DELETE" }), () => (onSaved(), onClose()))}>Delete</Button>
          )}
        </div>
      </form>
    </Sheet>
  );
}

