"use client";

import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EventCalendar } from "@/components/event-calendar";
import { RegistrationChip } from "@/components/live/live";
import { useNow } from "@/components/live/use-now";
import { isPastAt } from "@/lib/registration";

export type BrowserEvent = {
  slug: string;
  /** Unique per date; a repeating event has one entry per date. */
  id: string;
  href: string;
  seriesSize?: number;
  title: string;
  summary: string;
  /** Pre-formatted Eastern date/time label, or null. */
  when: string | null;
  /** "Fri · 2:00 PM" (Eastern); the date block carries day + month. */
  weekdayTime: string | null;
  startsAt: string | null;
  /** Eastern "YYYY-MM-DD", or null when undated. */
  day: string | null;
  endsAt: string | null;
  /** Past as of the build. The browser recomputes it with the visitor's clock. */
  past: boolean;
  status?: string | null;
  previousStartsAt?: string | null;
  registrationUrl?: string | null;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
  soldOut?: boolean | null;
  statusLabel: string | null;
  previous?: string | null;
  tentative?: boolean;
  category: string | null;
  modality: string | null;
  venue: string | null;
  free: boolean;
};

type When = "upcoming" | "past" | "all";
type View = "list" | "grid";
type Filters = { q: string; cat: string[]; fmt: string; free: boolean; when: When; view: View };

const CATEGORY_ORDER = ["Academic", "Advocacy", "Community", "Trip", "Wellness", "Other"];
const FORMATS = ["In person", "Virtual", "Hybrid"];
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const TBA = "tba";

const toDate = (monthKey: string) => {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1));
};
const noopSubscribe = () => () => {};

function parse(search: string, defaultWhen: When): Filters {
  const p = new URLSearchParams(search);
  const w = p.get("when");
  return {
    q: p.get("q") ?? "",
    cat: (p.get("cat") ?? "").split(",").filter(Boolean),
    fmt: p.get("fmt") ?? "",
    free: p.get("free") === "1",
    when: w === "upcoming" || w === "past" || w === "all" ? w : defaultWhen,
    view: p.get("view") === "grid" ? "grid" : "list",
  };
}

function serialize(f: Filters, defaultWhen: When) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.cat.length) p.set("cat", f.cat.join(","));
  if (f.fmt) p.set("fmt", f.fmt);
  if (f.free) p.set("free", "1");
  if (f.when !== defaultWhen) p.set("when", f.when);
  if (f.view === "grid") p.set("view", "grid");
  const s = p.toString();
  return s ? `?${s}` : "";
}

const chip = (on: boolean) =>
  `inline-flex min-h-11 items-center gap-1.5 border px-3.5 text-sm font-semibold motion-safe:transition-colors motion-safe:duration-200 ${
    on ? "border-drexel-navy bg-drexel-navy text-white" : "border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy hover:bg-slate-50"
  }`;
const groupLabel = "mb-2 text-xs font-bold tracking-[0.18em] text-slate-500 uppercase";

export function EventsBrowser({ events: built, initialMonth, builtAt }: { events: BrowserEvent[]; initialMonth: string; hasUpcoming?: boolean; builtAt: number }) {
  // Upcoming vs past follows the visitor's clock, so events move to "Past" without a rebuild.
  const now = useNow(builtAt);
  const events = useMemo(() => built.map((e) => ({ ...e, past: isPastAt(e, now) })), [built, now]);
  const hasUpcoming = events.some((e) => !e.past);
  const defaultWhen: When = hasUpcoming ? "upcoming" : "all";
  // Server snapshot is "" so the first render matches the static HTML; the client then reads the real query.
  const search = useSyncExternalStore(noopSubscribe, () => window.location.search, () => "");
  const [local, setLocal] = useState<Filters | null>(null);
  const f = local ?? parse(search, defaultWhen);
  const update = (patch: Partial<Filters>) => {
    const next = { ...f, ...patch };
    setLocal(next);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${serialize(next, defaultWhen)}${window.location.hash}`);
  };

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) {
      const c = e.category && CATEGORY_ORDER.includes(e.category) ? e.category : e.category ? "Other" : null;
      if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return CATEGORY_ORDER.filter((c) => counts.has(c)).map((c) => [c, counts.get(c)!] as const);
  }, [events]);
  const formats = useMemo(() => FORMATS.filter((m) => events.some((e) => e.modality === m)), [events]);
  const anyFree = events.some((e) => e.free);

  const filtered = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return events.filter((e) => {
      if (f.when === "upcoming" && e.past) return false;
      if (f.when === "past" && !e.past) return false;
      if (f.cat.length) {
        const c = e.category && CATEGORY_ORDER.includes(e.category) ? e.category : e.category ? "Other" : "";
        if (!f.cat.includes(c)) return false;
      }
      if (f.fmt && e.modality !== f.fmt) return false;
      if (f.free && !e.free) return false;
      if (q && ![e.title, e.summary, e.venue ?? ""].some((s) => s.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [events, f.q, f.cat, f.fmt, f.free, f.when]);

  const groups = useMemo(() => {
    const map = new Map<string, BrowserEvent[]>();
    for (const e of filtered) {
      const k = e.day ? e.day.slice(0, 7) : TBA;
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    const desc = f.when === "past";
    const dated = [...map.keys()].filter((k) => k !== TBA).sort((a, b) => (desc ? b.localeCompare(a) : a.localeCompare(b)));
    for (const k of dated) {
      map.get(k)!.sort((a, b) => (desc ? (b.startsAt ?? "").localeCompare(a.startsAt ?? "") : (a.startsAt ?? "").localeCompare(b.startsAt ?? "")));
    }
    const keys = map.has(TBA) ? [...dated, TBA] : dated;
    return keys.map((k) => ({ key: k, items: map.get(k)! }));
  }, [filtered, f.when]);

  const calendarEvents = useMemo(
    () => filtered.flatMap((e) => (e.startsAt ? [{ slug: e.id, href: e.href, title: e.title, startsAt: e.startsAt }] : [])),
    [filtered],
  );

  const [active, setActive] = useState<string | null>(null);
  const [calMonth, setCalMonth] = useState<string | null>(null);
  const [highlightDay, setHighlightDay] = useState<string | null>(null);
  const firstDated = groups.find((g) => g.key !== TBA)?.key ?? null;
  const activeMonth = active && groups.some((g) => g.key === active) ? active : firstDated;
  const shownCalMonth = calMonth ?? activeMonth ?? initialMonth;

  // Scroll spy: highlight the month section nearest the top of the viewport.
  const groupKeys = groups.map((g) => g.key).join("|");
  useEffect(() => {
    if (!groupKeys || typeof IntersectionObserver === "undefined") return;
    const visible = new Set<string>();
    const els = groupKeys.split("|").map((k) => document.getElementById(`month-${k}`)).filter((el): el is HTMLElement => !!el);
    const order = groupKeys.split("|");
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          const k = (en.target as HTMLElement).dataset.month!;
          if (en.isIntersecting) visible.add(k);
          else visible.delete(k);
        }
        const top = order.find((k) => visible.has(k));
        if (top) {
          setActive(top);
          if (top !== TBA) setCalMonth(top);
        }
      },
      // Count a month as "current" once it passes below the sticky header and month bar.
      { rootMargin: `-${(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0) + 140}px 0px -50% 0px` },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [groupKeys]);

  const chipBar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!activeMonth) return;
    // Move only the month bar sideways. scrollIntoView() would also nudge the page up or down,
    // which fights the visitor's own scrolling and makes the page feel stuck between months.
    const bar = chipBar.current;
    const el = bar?.querySelector<HTMLElement>(`[data-chip="${activeMonth}"]`);
    if (!bar || !el) return;
    const left = el.getBoundingClientRect().left - bar.getBoundingClientRect().left + bar.scrollLeft;
    const right = left + el.offsetWidth;
    if (left < bar.scrollLeft + 16) bar.scrollLeft = Math.max(0, left - 16);
    else if (right > bar.scrollLeft + bar.clientWidth - 16) bar.scrollLeft = right - bar.clientWidth + 16;
  }, [activeMonth]);

  const smooth = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") as ScrollBehavior;
  const jumpTo = (k: string) => {
    setActive(k);
    if (k !== TBA) setCalMonth(k);
    document.getElementById(`month-${k}`)?.scrollIntoView({ behavior: smooth(), block: "start" });
  };
  const selectDay = (day: string | null) => {
    setHighlightDay(day);
    if (!day) return;
    const card = document.querySelector<HTMLElement>(`[data-day="${day}"]`);
    card?.scrollIntoView({ behavior: smooth(), block: "center" });
    card?.querySelector<HTMLAnchorElement>("a")?.focus({ preventScroll: true });
  };

  const isFiltered = Boolean(f.q || f.cat.length || f.fmt || f.free || f.when !== defaultWhen);
  const reset = () => update({ q: "", cat: [], fmt: "", free: false, when: defaultWhen });
  const facetCount = f.cat.length + (f.fmt ? 1 : 0) + (f.free ? 1 : 0);
  const [panelOpen, setPanelOpen] = useState(false);
  // Changes whenever the result set changes, to replay the soft fade on filter changes.
  const resultKey = `${f.when}|${f.q}|${f.cat.join()}|${f.fmt}|${f.free}|${f.view}`;
  const toggleCat = (c: string) => update({ cat: f.cat.includes(c) ? f.cat.filter((x) => x !== c) : [...f.cat, c] });

  const tabs: [When, string][] = [
    ["upcoming", "Upcoming"],
    ["past", "Past"],
    ["all", "All"],
  ];

  return (
    <div>
      {/* Filter bar */}
      <div className="relative z-10 -mt-6 border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-4 shadow-lg shadow-slate-900/5 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="event-search" className="sr-only">Search events</label>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id="event-search"
              type="search"
              value={f.q}
              onChange={(e) => update({ q: e.target.value })}
              placeholder="Search by title, description or venue"
              className="block min-h-12 w-full border border-slate-300 bg-white pr-3 pl-10 text-base placeholder:text-slate-500 focus:border-drexel-navy"
            />
          </div>
          <div className="flex items-center gap-2">
            <div role="group" aria-label="Show events" className="flex flex-1 md:flex-none">
              {tabs.map(([v, label]) => (
                <button key={v} type="button" aria-pressed={f.when === v} onClick={() => update({ when: v })} className={`${chip(f.when === v)} -ml-px min-h-12 flex-1 justify-center first:ml-0 md:flex-none md:px-5`}>
                  {label}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Layout" className="hidden sm:flex">
              {(["list", "grid"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={f.view === v}
                  aria-label={v === "list" ? "List view" : "Grid view"}
                  title={v === "list" ? "List view" : "Grid view"}
                  onClick={() => update({ view: v })}
                  className={`${chip(f.view === v)} -ml-px min-h-12 w-12 justify-center px-0 first:ml-0`}
                >
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    {v === "list" ? <path d="M4 6h16M4 12h16M4 18h16" /> : <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />}
                  </svg>
                </button>
              ))}
            </div>
          </div>
        </div>

        {(categories.length > 0 || formats.length > 1 || anyFree) && (
          <>
            <button
              type="button"
              aria-expanded={panelOpen}
              aria-controls="event-facets"
              onClick={() => setPanelOpen((o) => !o)}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-between border border-slate-300 px-3.5 text-sm font-semibold text-drexel-navy md:hidden"
            >
              <span className="inline-flex items-center gap-2">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
                Filters
                {facetCount > 0 && <span className="inline-flex size-5 items-center justify-center rounded-full bg-drexel-gold text-xs text-drexel-navy">{facetCount}</span>}
              </span>
              <span aria-hidden="true" className={`motion-safe:transition-transform ${panelOpen ? "rotate-180" : ""}`}>▾</span>
            </button>
            <div
              id="event-facets"
              className={`${panelOpen ? "grid" : "hidden"} mt-4 gap-4 md:grid md:grid-cols-[auto_auto_1fr] md:items-start md:gap-8 md:border-t md:border-slate-200 md:pt-4`}
            >
              {categories.length > 0 && (
                <div>
                  <p className={groupLabel} id="facet-cat">Category</p>
                  <div role="group" aria-labelledby="facet-cat" className="flex flex-wrap gap-2">
                    {categories.map(([c, n]) => (
                      <button key={c} type="button" aria-pressed={f.cat.includes(c)} onClick={() => toggleCat(c)} className={chip(f.cat.includes(c))}>
                        {c} <span className="text-xs font-normal opacity-75">{n}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {(formats.length > 1 || anyFree) && (
                <div>
                  <p className={groupLabel} id="facet-fmt">Format</p>
                  <div role="group" aria-labelledby="facet-fmt" className="flex flex-wrap gap-2">
                    {formats.length > 1 && formats.map((m) => (
                      <button key={m} type="button" aria-pressed={f.fmt === m} onClick={() => update({ fmt: f.fmt === m ? "" : m })} className={chip(f.fmt === m)}>
                        {m}
                      </button>
                    ))}
                    {anyFree && (
                      <button type="button" aria-pressed={f.free} onClick={() => update({ free: !f.free })} className={chip(f.free)}>
                        Free only
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <p aria-live="polite" className="text-sm text-slate-700">
            <span className="font-bold text-drexel-navy">{filtered.length}</span> {filtered.length === 1 ? "event" : "events"}
            {f.when !== "all" && <span> · {f.when}</span>}
          </p>
          {isFiltered && (
            <button type="button" onClick={reset} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-drexel-blue underline underline-offset-4 hover:text-drexel-navy">
              Clear all filters
            </button>
          )}
        </div>
      </div>

      {groups.length > 1 && (
        <nav aria-label="Jump to month" className="sticky top-[var(--header-h,0px)] z-20 -mx-5 mt-8 border-b border-slate-200 bg-canvas/90 px-5 py-2 backdrop-blur sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
          <div ref={chipBar} className="flex snap-x snap-mandatory gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {groups.map((g) => {
              const on = g.key === activeMonth;
              const label = g.key === TBA ? "Date TBA" : `${monthShort.format(toDate(g.key))} ${g.key.slice(2, 4)}`;
              return (
                <button
                  key={g.key}
                  type="button"
                  data-chip={g.key}
                  aria-current={on ? "true" : undefined}
                  onClick={() => jumpTo(g.key)}
                  className={`${chip(on)} min-h-10 shrink-0 snap-start whitespace-nowrap font-display text-base tracking-wide uppercase`}
                >
                  {label} <span className={`text-xs ${on ? "text-drexel-gold" : "text-slate-500"}`}>{g.items.length}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div key={resultKey} className="min-w-0 motion-safe:animate-[results-in_300ms_ease-out]">
          {groups.length === 0 ? (
            <div className="relative overflow-hidden border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <svg aria-hidden="true" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto text-drexel-gold">
                <rect x="3" y="4" width="18" height="17" /><path d="M16 2v4M8 2v4M3 10h18M9 14l6 5M15 14l-6 5" />
              </svg>
              <p className="mt-4 font-display text-3xl font-bold text-drexel-navy uppercase">No events match</p>
              <p className="mx-auto mt-2 max-w-sm text-slate-700">
                {f.q ? <>Nothing matches “{f.q}”. </> : null}Try a different search, fewer filters, or browse all dates.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={reset} className="inline-flex min-h-11 items-center bg-drexel-navy px-5 font-display text-lg font-bold tracking-wide text-white uppercase hover:bg-drexel-blue motion-safe:transition-colors">
                  Reset filters
                </button>
                {f.when !== "all" && (
                  <button type="button" onClick={() => update({ when: "all" })} className="inline-flex min-h-11 items-center border-2 border-drexel-navy px-5 font-display text-lg font-bold tracking-wide text-drexel-navy uppercase hover:bg-drexel-navy hover:text-white motion-safe:transition-colors">
                    Show all dates
                  </button>
                )}
              </div>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.key} id={`month-${g.key}`} data-month={g.key} aria-labelledby={`month-h-${g.key}`} className="scroll-mt-[calc(var(--header-h,0px)+4rem)] pb-10">
                <h2
                  id={`month-h-${g.key}`}
                  className={`${groups.length > 1 ? "top-[calc(var(--header-h,0px)+3.6rem)]" : "top-[var(--header-h,0px)]"} sticky z-10 flex items-baseline gap-3 border-b-2 border-drexel-navy bg-canvas/95 py-3 text-[clamp(1.75rem,1.5vw+1rem,2.25rem)] leading-none backdrop-blur`}
                >
                  {g.key === TBA ? "Date to be announced" : monthName.format(toDate(g.key))}
                  <span className="font-sans text-sm font-semibold tracking-normal text-slate-500 normal-case">
                    {g.items.length} {g.items.length === 1 ? "event" : "events"}
                  </span>
                </h2>
                <ul className={`mt-5 grid gap-5 ${f.view === "grid" ? "sm:grid-cols-2" : ""}`}>
                  {g.items.map((e, i) => (
                    <EventCard key={e.id} event={e} builtAt={builtAt} index={i} grid={f.view === "grid"} highlighted={!!highlightDay && e.day === highlightDay} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        <aside aria-label="Calendar" className="hidden lg:sticky lg:top-[calc(var(--header-h,0px)+5rem)] lg:block lg:self-start">
          <EventCalendar
            events={calendarEvents}
            initialMonth={initialMonth}
            month={shownCalMonth}
            onMonthChange={setCalMonth}
            onDaySelect={selectDay}
          />
        </aside>
      </div>
      <style>{"@keyframes results-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}"}</style>
    </div>
  );
}

function EventCard({ event: e, highlighted, grid, index, builtAt }: { event: BrowserEvent; highlighted: boolean; grid: boolean; index: number; builtAt: number }) {
  const d = e.day ? new Date(`${e.day}T12:00:00Z`) : null;
  const status = e.statusLabel;
  const canceled = status === "Canceled";
  const postponed = status === "Postponed";
  const accent = canceled ? "border-t-red-600" : postponed ? "border-t-amber-400" : e.past ? "border-t-slate-300" : "border-t-drexel-gold";
  const dateBlock = d ? (
    <>
      <span className="font-display text-sm font-bold tracking-[0.18em] text-drexel-gold uppercase">{monthShort.format(d)}</span>
      <span className="font-display text-5xl leading-none font-bold">{d.getUTCDate()}</span>
    </>
  ) : (
    <span className="font-display text-xl tracking-wide uppercase">TBA</span>
  );
  return (
    <Reveal
      as="li"
      delay={Math.min(index, 5) * 70}
      data-day={e.day ?? undefined}
      className={`group relative flex border border-t-4 border-slate-200 bg-white shadow-sm hover:shadow-lg motion-safe:transition motion-safe:duration-300 motion-safe:ease-out motion-safe:hover:-translate-y-1 ${accent} ${
        grid ? "flex-col" : "flex-row"
      } ${highlighted ? "ring-2 ring-drexel-blue ring-offset-2" : ""} has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-drexel-blue has-[a:focus-visible]:ring-offset-2`}
    >
      <div
        aria-hidden="true"
        className={`flex shrink-0 text-white ${e.past ? "bg-slate-600" : "bg-drexel-navy"} ${
          grid ? "items-baseline gap-3 px-5 py-3 [&>span:last-child]:text-3xl" : "w-20 flex-col items-center justify-center gap-1 sm:w-24"
        }`}
      >
        {dateBlock}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          {e.previous && !e.past && <s className="text-slate-500 decoration-2"><span className="sr-only">Originally </span>{e.previous}</s>}
          {e.weekdayTime && <time dateTime={e.startsAt ?? undefined} className="font-semibold text-slate-700">{e.previous && !e.past && <span className="sr-only">New date: </span>}{e.weekdayTime}{e.tentative && !e.past && <span className="ml-1 font-normal text-amber-800">(tentative)</span>}</time>}
          {e.tentative && !e.past && <span className="border border-amber-500 bg-amber-50 px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] text-amber-900 uppercase">Tentative</span>}
          {e.category && <span className="border border-slate-300 px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] text-slate-700 uppercase">{e.category}</span>}
          {(e.seriesSize ?? 0) > 1 && (
            <span className="inline-flex items-center gap-1 border border-drexel-blue/30 bg-sky-50 px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] text-drexel-blue uppercase">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" /></svg>
              Repeats
            </span>
          )}
          {e.free && <span className="bg-drexel-gold/30 px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] text-drexel-navy uppercase">Free</span>}
          <RegistrationChip event={e} builtAt={builtAt} />
          {status && <span className={`px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] text-white uppercase ${canceled ? "bg-red-700" : postponed ? "bg-amber-300 !text-slate-900" : status === "Rescheduled" && !e.past ? "bg-sky-700" : "bg-slate-600"}`}>{status}</span>}
        </div>
        <h3 className="mt-3 text-2xl leading-[1.1] text-balance">
          <Link href={e.href} className={`line-clamp-2 outline-none after:absolute after:inset-0 after:content-[''] group-hover:text-drexel-blue ${canceled ? "text-slate-500 line-through decoration-red-600 decoration-2" : ""}`}>
            {e.title}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-slate-700">{e.summary}</p>
        {(e.venue || e.modality) && (
          <p className="mt-auto flex items-start gap-1.5 pt-4 text-sm text-slate-600">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 shrink-0 text-drexel-blue">
              <path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" />
            </svg>
            <span className="line-clamp-1">{e.venue ?? e.modality}</span>
          </p>
        )}
      </div>
      <span aria-hidden="true" className="absolute right-5 bottom-5 hidden text-drexel-blue opacity-0 group-hover:opacity-100 motion-safe:transition motion-safe:duration-300 motion-safe:group-hover:translate-x-1 sm:block">
        →
      </span>
    </Reveal>
  );
}
