"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EventCalendar } from "@/components/event-calendar";

export type BrowserEvent = {
  slug: string;
  title: string;
  summary: string;
  /** Pre-formatted Eastern date/time label, or null. */
  when: string | null;
  startsAt: string | null;
  /** Eastern "YYYY-MM-DD", or null when undated. */
  day: string | null;
  past: boolean;
  statusLabel: string | null;
  category: string | null;
  modality: string | null;
  venue: string | null;
  free: boolean;
};

type When = "upcoming" | "past" | "all";
type Filters = { q: string; cat: string[]; fmt: string; free: boolean; when: When };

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
  };
}

function serialize(f: Filters, defaultWhen: When) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.cat.length) p.set("cat", f.cat.join(","));
  if (f.fmt) p.set("fmt", f.fmt);
  if (f.free) p.set("free", "1");
  if (f.when !== defaultWhen) p.set("when", f.when);
  const s = p.toString();
  return s ? `?${s}` : "";
}

const chip = (on: boolean) =>
  `inline-flex min-h-11 items-center gap-1.5 border px-3 text-sm font-semibold ${
    on ? "border-drexel-navy bg-drexel-navy text-white" : "border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy"
  }`;

export function EventsBrowser({ events, initialMonth, hasUpcoming }: { events: BrowserEvent[]; initialMonth: string; hasUpcoming: boolean }) {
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
    () => filtered.flatMap((e) => (e.startsAt ? [{ slug: e.slug, title: e.title, startsAt: e.startsAt }] : [])),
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
    const el = chipBar.current?.querySelector<HTMLElement>(`[data-chip="${activeMonth}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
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
  const toggleCat = (c: string) => update({ cat: f.cat.includes(c) ? f.cat.filter((x) => x !== c) : [...f.cat, c] });

  const tabs: [When, string][] = [
    ["upcoming", "Upcoming"],
    ["past", "Past"],
    ["all", "All"],
  ];

  return (
    <div className="mt-8">
      <div className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label htmlFor="event-search" className="font-display text-sm font-bold tracking-wide text-slate-700 uppercase">
              Search events
            </label>
            <input
              id="event-search"
              type="search"
              value={f.q}
              onChange={(e) => update({ q: e.target.value })}
              placeholder="Title, description or venue"
              className="mt-1 block min-h-11 w-full border border-slate-300 bg-white px-3 text-base"
            />
          </div>
          <div role="group" aria-label="Show events" className="flex">
            {tabs.map(([v, label]) => (
              <button key={v} type="button" aria-pressed={f.when === v} onClick={() => update({ when: v })} className={`${chip(f.when === v)} -ml-px first:ml-0 px-4`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {(categories.length > 0 || formats.length > 1 || anyFree) && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {categories.length > 0 && (
              <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
                {categories.map(([c, n]) => (
                  <button key={c} type="button" aria-pressed={f.cat.includes(c)} onClick={() => toggleCat(c)} className={chip(f.cat.includes(c))}>
                    {c} <span className="text-xs opacity-80">({n})</span>
                  </button>
                ))}
              </div>
            )}
            {formats.length > 1 && (
              <div role="group" aria-label="Format" className="flex flex-wrap gap-2">
                {formats.map((m) => (
                  <button key={m} type="button" aria-pressed={f.fmt === m} onClick={() => update({ fmt: f.fmt === m ? "" : m })} className={chip(f.fmt === m)}>
                    {m}
                  </button>
                ))}
              </div>
            )}
            {anyFree && (
              <button type="button" aria-pressed={f.free} onClick={() => update({ free: !f.free })} className={chip(f.free)}>
                Free only
              </button>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <p aria-live="polite" className="text-sm font-semibold text-slate-700">
            {filtered.length} {filtered.length === 1 ? "event" : "events"}
          </p>
          {isFiltered && (
            <button type="button" onClick={reset} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-drexel-blue underline">
              Clear all filters
            </button>
          )}
        </div>
      </div>

      {groups.length > 1 && (
        <nav aria-label="Jump to month" className="sticky top-[var(--header-h,0px)] z-20 -mx-5 mt-6 border-b border-slate-200 bg-canvas/95 px-5 py-2 backdrop-blur sm:-mx-8 sm:px-8">
          <div ref={chipBar} className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1">
            {groups.map((g) => {
              const on = g.key === activeMonth;
              const label = g.key === TBA ? "Date TBA" : `${monthShort.format(toDate(g.key))} ${g.key.slice(0, 4)}`;
              return (
                <button
                  key={g.key}
                  type="button"
                  data-chip={g.key}
                  aria-current={on ? "true" : undefined}
                  onClick={() => jumpTo(g.key)}
                  className={`${chip(on)} shrink-0 snap-start whitespace-nowrap font-display tracking-wide uppercase`}
                >
                  {label} <span className="text-xs opacity-80">{g.items.length}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {groups.length === 0 ? (
            <div className="border border-slate-200 bg-white p-8 text-center shadow-sm">
              <p className="font-display text-2xl tracking-wide text-drexel-navy uppercase">No events match</p>
              <p className="mt-2 text-slate-700">Try a different search or fewer filters.</p>
              <button type="button" onClick={reset} className="mt-4 inline-flex min-h-11 items-center bg-drexel-navy px-5 font-display font-bold tracking-wide text-white uppercase hover:bg-drexel-navy-dark">
                Reset filters
              </button>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.key} id={`month-${g.key}`} data-month={g.key} aria-labelledby={`month-h-${g.key}`} className="scroll-mt-[calc(var(--header-h,0px)+4rem)] pb-8">
                <h2 id={`month-h-${g.key}`} className="sticky top-[calc(var(--header-h,0px)+3.5rem)] z-10 bg-canvas/95 py-2 text-2xl backdrop-blur">
                  {g.key === TBA ? "Date to be announced" : monthName.format(toDate(g.key))}
                  <span className="text-slate-600"> · {g.items.length} {g.items.length === 1 ? "event" : "events"}</span>
                </h2>
                <ul className="mt-3 grid gap-4">
                  {g.items.map((e) => (
                    <EventCard key={e.slug} event={e} highlighted={!!highlightDay && e.day === highlightDay} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        <aside className="order-first lg:order-none lg:sticky lg:top-[calc(var(--header-h,0px)+5rem)] lg:self-start">
          <EventCalendar
            events={calendarEvents}
            initialMonth={initialMonth}
            month={shownCalMonth}
            onMonthChange={setCalMonth}
            onDaySelect={selectDay}
          />
        </aside>
      </div>
    </div>
  );
}

function EventCard({ event: e, highlighted }: { event: BrowserEvent; highlighted: boolean }) {
  const d = e.day ? new Date(`${e.day}T12:00:00Z`) : null;
  const status = e.past ? "Past event" : e.statusLabel;
  return (
    <li
      data-day={e.day ?? undefined}
      className={`relative flex border border-slate-200 bg-white shadow-sm transition motion-safe:hover:-translate-y-0.5 hover:shadow-md ${
        e.past ? "border-t-4 border-t-slate-300" : "border-t-4 border-t-drexel-gold"
      } ${highlighted ? "ring-2 ring-drexel-blue ring-offset-2" : ""}`}
    >
      <div aria-hidden="true" className={`flex w-20 shrink-0 flex-col items-center justify-center text-white ${e.past ? "bg-slate-500" : "bg-drexel-navy"}`}>
        {d ? (
          <>
            <span className="font-display text-4xl leading-none font-bold">{d.getUTCDate()}</span>
            <span className="mt-1 font-display text-sm tracking-widest uppercase">{monthShort.format(d)}</span>
          </>
        ) : (
          <span className="font-display text-lg tracking-wide uppercase">TBA</span>
        )}
      </div>
      <div className="min-w-0 flex-1 p-5">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-700">
          {status && <span className={`px-2 py-0.5 font-display tracking-wide text-white uppercase ${e.past ? "bg-slate-600" : "bg-drexel-navy"}`}>{status}</span>}
          {e.category && <span className="border border-slate-300 px-2 py-0.5 font-display tracking-wide text-drexel-navy uppercase">{e.category}</span>}
          {e.free && <span className="bg-drexel-gold px-2 py-0.5 font-display tracking-wide text-drexel-navy uppercase">Free</span>}
          {e.when && <time dateTime={e.startsAt ?? undefined}>{e.when}</time>}
        </p>
        <h3 className="mt-2 text-2xl">
          <Link href={`/events/${e.slug}/`} className="after:absolute after:inset-0 after:content-[''] hover:text-drexel-blue hover:underline">
            {e.title}
          </Link>
        </h3>
        {(e.venue || e.modality) && <p className="text-sm text-slate-600">{[e.modality, e.venue].filter(Boolean).join(" · ")}</p>}
        <p className="mt-2 text-slate-700">{e.summary}</p>
      </div>
    </li>
  );
}
