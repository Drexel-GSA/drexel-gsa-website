"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Deadline } from "./api";
import { addDays, daysUntil, fromNow, placeFlags } from "./home-data";
import { hue } from "./look";

const DAYS = 70;
const ROW = 42;
const fmt = (ymd: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(`${ymd}T00:00:00Z`));
export const shortDay = (ymd: string) => fmt(ymd, { month: "short", day: "numeric" });
export const longDay = (ymd: string) => fmt(ymd, { weekday: "long", month: "long", day: "numeric" });

/** The next ten weeks. Wide screens get a time axis with a flag per date; narrow ones get the same dates down a line. */
export function Horizon({ dates, today, selected, onSelect }: { dates: Deadline[]; today: string; selected: number | null; onSelect: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [only, setOnly] = useState<string | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const name = (d: Deadline) => d.department ?? "Whole board";
  const shown = dates.filter((d) => daysUntil(today, d.due_on) <= DAYS);
  const groups = [...new Set(shown.map(name))].sort();
  const maxLabel = width > 1000 ? 340 : 260;
  const labelWidth = (d: Deadline) => Math.min(maxLabel, 40 + (d.title.length + 7) * 7.9);
  const plot = width - maxLabel;
  const flags = plot > 320 ? placeFlags(shown, { today, days: DAYS, width: plot, labelWidth }) : [];
  const height = (Math.max(0, ...flags.map((f) => f.row)) + 1) * ROW + 26;
  const weeks = Array.from({ length: DAYS / 7 + 1 }, (_, i) => addDays(today, i * 7));
  const dim = (d: Deadline) => only !== null && name(d) !== only;

  return (
    <div>
      {groups.length > 1 && (
        <ul className="-ml-3.5 flex flex-wrap gap-x-2 gap-y-1" aria-label="Highlight one department">
          {groups.map((g) => (
            <li key={g}>
              <button type="button" aria-pressed={only === g} onClick={() => setOnly(only === g ? null : g)} className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[0.95rem] transition-colors ${only === g ? "bg-white text-drexel-navy" : "text-slate-100 hover:bg-white/10"}`}>
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: only === g && g !== "Whole board" ? hue(g).deep : only === g ? "#07294d" : hue(g).bright }} />
                {g}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div ref={box} className="mt-5">
        {shown.length === 0 && width > 0 && <p className="pb-8 text-lg text-slate-200">No dates in the next ten weeks. Add one in the calendar and it will show here.</p>}
        {shown.length > 0 && plot > 320 && (
          <div className="relative" style={{ height: height + 44 }}>
            {/* Time axis: a tick a week, gold for today. */}
            <div aria-hidden="true" className="portal-axis absolute right-0 left-0 h-px bg-white/35" style={{ top: height }} />
            {weeks.map((w, i) => (
              <span key={w} aria-hidden="true" className={`absolute text-sm whitespace-nowrap ${i === 0 ? "font-bold text-drexel-gold" : "text-slate-300"}`} style={{ left: (i * 7 * plot) / DAYS, top: height }}>
                <span className={`block h-2 w-px ${i === 0 ? "bg-drexel-gold" : "bg-white/35"}`} />
                <span className="mt-1.5 block">{i === 0 ? "Today" : i % 2 === 0 || plot > 760 ? shortDay(w) : ""}</span>
              </span>
            ))}
            <span aria-hidden="true" className="absolute top-0 left-0 w-0.5 bg-drexel-gold" style={{ height }} />
            <ul aria-label="Dates in the next ten weeks">
              {flags.map(({ item, x, row }, i) => {
                const c = hue(item.department).bright;
                const top = row * ROW;
                const on = selected === item.id;
                return (
                  <li key={item.id} className={`transition-opacity duration-300 ${dim(item) ? "opacity-20" : ""}`} style={{ "--wait": `${0.25 + i * 0.07}s` } as CSSProperties}>
                    <span aria-hidden="true" className="portal-stem absolute w-0.5" style={{ left: x, top, height: height - top, background: c }} />
                    <span aria-hidden="true" className="absolute size-2.5 rounded-full" style={{ left: x - 4, top: height - 5, background: c }} />
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => onSelect(item.id)}
                      className="portal-flag absolute flex h-[34px] items-center gap-2.5 rounded-r-full px-3.5 text-left text-[0.95rem] whitespace-nowrap transition-[background-color,color] hover:brightness-125"
                      style={{ left: x, top, maxWidth: maxLabel, background: on ? c : `color-mix(in oklab, ${c} 24%, #07294d)`, color: on ? "#051d38" : "#fff" }}
                    >
                      <span className="font-bold">{shortDay(item.due_on)}</span>
                      <span className="truncate">{item.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {shown.length > 0 && width > 0 && plot <= 320 && (
          <ol className="relative ml-1.5 border-l-2 border-white/25" aria-label="Dates in the next ten weeks">
            <li className="relative pb-4 pl-6 font-bold text-drexel-gold"><span aria-hidden="true" className="absolute top-1.5 -left-[7px] size-3 rounded-full bg-drexel-gold" />Today</li>
            {shown.map((d) => {
              const c = hue(d.department).bright;
              const on = selected === d.id;
              return (
                <li key={d.id} className={`relative pb-2 pl-6 transition-opacity ${dim(d) ? "opacity-25" : ""}`}>
                  <span aria-hidden="true" className="absolute top-4 -left-[7px] size-3 rounded-full" style={{ background: c }} />
                  <button type="button" aria-pressed={on} onClick={() => onSelect(d.id)} className="block w-full rounded-2xl px-4 py-2.5 text-left" style={{ background: on ? c : `color-mix(in oklab, ${c} 20%, #07294d)`, color: on ? "#051d38" : "#fff" }}>
                    <span className="block text-[0.95rem] font-bold">{shortDay(d.due_on)}, {fromNow(today, d.due_on)}</span>
                    <span className="block">{d.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

