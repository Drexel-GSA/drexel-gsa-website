"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";

export type CalendarEvent = { slug: string; href?: string; title: string; startsAt: string };

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const timeLabel = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
const longDay = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Props = {
  events: CalendarEvent[];
  /** "YYYY-MM" month shown first (uncontrolled), chosen on the server. */
  initialMonth: string;
  /** Controlled month ("YYYY-MM"). When set, pair with onMonthChange. */
  month?: string;
  onMonthChange?: (month: string) => void;
  /** Called with the Eastern day key ("YYYY-MM-DD") when a highlighted day is chosen. */
  onDaySelect?: (day: string | null) => void;
};

export function EventCalendar({ events, initialMonth, month: controlled, onMonthChange, onDaySelect }: Props) {
  const calendarTitle = useId();
  const [own, setOwn] = useState(initialMonth);
  const month = controlled ?? own;
  const [sel, setSelected] = useState<string | null>(null);
  const selected = sel?.startsWith(month) ? sel : null;

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events) {
      const k = dayKey.format(new Date(e.startsAt));
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return map;
  }, [events]);

  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: first.getUTCDay() }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const key = (d: number) => `${month}-${String(d).padStart(2, "0")}`;
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    const next = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    setOwn(next);
    onMonthChange?.(next);
    setSelected(null);
  };
  const eventsThisMonth = [...byDay.entries()].filter(([k]) => k.startsWith(month)).reduce((n, [, v]) => n + v.length, 0);
  const selectedEvents = selected ? byDay.get(selected) ?? [] : [];

  return (
    <section aria-labelledby={calendarTitle} className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => shift(-1)} className="inline-flex h-11 w-11 items-center justify-center text-xl hover:bg-slate-100" aria-label="Previous month">
          ‹
        </button>
        <h2 id={calendarTitle} className="text-2xl" aria-live="polite">
          {monthLabel.format(first)}
        </h2>
        <button type="button" onClick={() => shift(1)} className="inline-flex h-11 w-11 items-center justify-center text-xl hover:bg-slate-100" aria-label="Next month">
          ›
        </button>
      </div>
      <p className="sr-only" aria-live="polite">{eventsThisMonth} events this month</p>

      <table className="mt-2 w-full table-fixed text-center text-sm">
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="pb-1 font-display text-xs font-semibold tracking-wide text-slate-500 uppercase"><span aria-hidden="true">{d.slice(0, 2)}</span><span className="sr-only">{d}</span></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: Math.ceil(cells.length / 7) }, (_, row) => (
            <tr key={row}>
              {cells.slice(row * 7, row * 7 + 7).map((d, i) => {
                if (!d) return <td key={i} />;
                const k = key(d);
                const list = byDay.get(k);
                const isSel = selected === k;
                return (
                  <td key={i} className="p-0.5">
                    {list ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(isSel ? null : k);
                          onDaySelect?.(isSel ? null : k);
                        }}
                        aria-pressed={isSel}
                        aria-label={`${longDay.format(new Date(Date.UTC(y, m - 1, d)))}: ${list.length} event${list.length > 1 ? "s" : ""}`}
                        className={`relative flex min-h-11 w-full items-center justify-center font-bold ${
                          isSel ? "bg-drexel-navy text-white" : "bg-drexel-gold/25 text-drexel-navy hover:bg-drexel-gold"
                        }`}
                      >
                        {d}
                        <span aria-hidden="true" className={`absolute bottom-1 h-1 w-1 rounded-full ${isSel ? "bg-drexel-gold" : "bg-drexel-navy"}`} />
                      </button>
                    ) : (
                      <span className="flex h-10 items-center justify-center text-slate-500">{d}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 min-h-12 border-t border-slate-200 pt-3 text-sm" aria-live="polite">
        {selected ? (
          <ul className="space-y-2">
            {selectedEvents.map((e) => (
              <li key={e.slug}>
                <span className="text-slate-600">{timeLabel.format(new Date(e.startsAt))} · </span>
                <Link href={e.href ?? `/events/${e.slug}/`} className="font-semibold underline hover:text-drexel-blue">{e.title}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-slate-600">
            {eventsThisMonth ? "Select a highlighted day to see its events." : "No GSA events this month."}
          </p>
        )}
      </div>
    </section>
  );
}
