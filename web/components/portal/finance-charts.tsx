"use client";

import { useState } from "react";
import { money, pct, shortMoney, type Totals } from "./finance-rules";

/**
 * Finance charts. Colors: an ordinal blue ramp for money that is spent (step 600) and committed (step 250), the default
 * categorical blue and orange for this year against last year, and the secondary text color for reference lines.
 * Every chart has a legend or direct labels, hover details, and a table view.
 */
export const C = { spent: "#1757ac", committed: "#84b9f3", track: "#e6ebf1", thisYear: "#257de0", lastYear: "#f47230", ref: "#64748b", over: "#c81e1e" };

function Legend({ items }: { items: { color: string; label: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          {i.dashed ? <span aria-hidden="true" className="w-5 border-t-[1.5px] border-dashed" style={{ borderColor: i.color }} /> : <span aria-hidden="true" className="size-3 rounded-sm" style={{ background: i.color }} />}
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function TableToggle({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-semibold text-drexel-blue">Show {label} as a table</summary>
      <div className="mt-2 overflow-x-auto">{children}</div>
    </details>
  );
}

/** Each budget as a bar: spent, then committed, on a track as long as the allocation. Over-allocated budgets run past it in red. */
export function BudgetBars({ rows }: { rows: { name: string; totals: Totals }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.totals.allocated, r.totals.spent + r.totals.committed)));
  return (
    <figure>
      <Legend items={[{ color: C.spent, label: "Spent" }, { color: C.committed, label: "Approved, not paid yet" }, { color: C.track, label: "Left" }]} />
      <ul className="mt-4 space-y-3.5">
        {rows.map((r, i) => {
          const t = r.totals;
          const used = t.spent + t.committed;
          const over = used > t.allocated;
          const w = (c: number) => `${(c / max) * 100}%`;
          return (
            <li key={r.name} className="grid grid-cols-[minmax(7rem,11rem)_minmax(0,1fr)_4.5rem] items-center gap-3" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <span className="truncate text-sm font-semibold text-slate-800" title={r.name}>{r.name}</span>
              <div className="relative h-6">
                <div className="absolute inset-y-0 left-0 rounded-r-[4px] bg-[var(--track)]" style={{ width: w(t.allocated), ["--track" as string]: C.track }} />
                <div className="absolute inset-y-0 left-0 flex gap-[2px]" style={{ width: w(used) }}>
                  {t.spent > 0 && <div className="h-full" style={{ flexGrow: t.spent, background: over && !t.committed ? C.over : C.spent, borderRadius: t.committed ? 0 : "0 4px 4px 0" }} />}
                  {t.committed > 0 && <div className="h-full rounded-r-[4px]" style={{ flexGrow: t.committed, background: over ? C.over : C.committed }} />}
                </div>
                {hover === i && (
                  <div role="tooltip" className="absolute top-7 left-0 z-10 w-64 rounded-xl bg-white p-3 text-sm shadow-lg ring-1 ring-slate-200">
                    <p className="font-semibold text-drexel-navy">{r.name}</p>
                    <p>Allocated {money(t.allocated)}</p>
                    <p>Spent {money(t.spent)} · Approved {money(t.committed)}</p>
                    {t.requested > 0 && <p>Waiting for Finance {money(t.requested)}</p>}
                    <p className={over ? "font-semibold text-red-800" : ""}>{over ? `Over by ${money(used - t.allocated)}` : `Left ${money(t.left)}`}</p>
                  </div>
                )}
              </div>
              <span className={`text-right text-sm tabular-nums ${over ? "font-semibold text-red-800" : "text-slate-700"}`}>{t.allocated ? `${pct(used, t.allocated)}%` : shortMoney(used)}</span>
            </li>
          );
        })}
      </ul>
      <TableToggle label="budgets">
        <table className="w-full min-w-[34rem] text-left">
          <thead><tr className="border-b border-slate-300">{["Budget", "Allocated", "Spent", "Approved", "Waiting", "Left"].map((h) => <th key={h} className="py-1.5 pr-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r.name} className="border-b border-slate-200"><td className="py-1.5 pr-3">{r.name}</td>{[r.totals.allocated, r.totals.spent, r.totals.committed, r.totals.requested, r.totals.left].map((v, i) => <td key={i} className="py-1.5 pr-3 tabular-nums">{money(v)}</td>)}</tr>)}</tbody>
        </table>
      </TableToggle>
    </figure>
  );
}

/** Running total of spending through the fiscal year, against last year, with the year's allocation as a reference line. */
export function SpendOverTime({ months, thisYear, lastYear, allocated, labels }: { months: string[]; thisYear: number[]; lastYear: number[] | null; allocated: number; labels: { thisYear: string; lastYear: string | null } }) {
  const [at, setAt] = useState<number | null>(null);
  const W = 640, H = 260, L = 58, R = 16, T = 14, B = 28;
  const top = Math.max(allocated, ...thisYear, ...(lastYear ?? []), 1) * 1.08;
  const x = (i: number) => L + (i * (W - L - R)) / (months.length - 1);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const ticks = niceTicks(top);
  const now = new Date().toISOString().slice(0, 7);
  const lastIdx = months.findIndex((m) => m > now);
  const upTo = lastIdx === -1 ? months.length : Math.max(lastIdx, 1);
  const path = (vals: number[], n = vals.length) => vals.slice(0, n).map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const mon = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  return (
    <figure>
      <Legend items={[{ color: C.thisYear, label: labels.thisYear }, ...(lastYear && labels.lastYear ? [{ color: C.lastYear, label: labels.lastYear }] : []), ...(allocated ? [{ color: C.ref, label: "Allocated this year", dashed: true }] : [])]} />
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label={`Spending so far: ${money(thisYear[upTo - 1] ?? 0)} of ${money(allocated)} allocated.`} onMouseLeave={() => setAt(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[13px]">{shortMoney(t)}</text>
          </g>
        ))}
        {months.map((m, i) => (i % 2 === 0 || months.length < 8 ? <text key={m} x={x(i)} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[13px]">{mon(m)}</text> : null))}
        {allocated > 0 && (
          <g>
            <line x1={L} x2={W - R} y1={y(allocated)} y2={y(allocated)} stroke={C.ref} strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={W - R} y={y(allocated) - 6} textAnchor="end" className="fill-slate-600 text-[13px] font-semibold">Allocated {shortMoney(allocated)}</text>
          </g>
        )}
        {lastYear && <path d={path(lastYear)} fill="none" stroke={C.lastYear} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        <path d={path(thisYear, upTo)} fill="none" stroke={C.thisYear} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(upTo - 1)} cy={y(thisYear[upTo - 1] ?? 0)} r={4.5} fill={C.thisYear} stroke="#fff" strokeWidth={2} />
        <text x={Math.min(x(upTo - 1) + 8, W - R - 40)} y={y(thisYear[upTo - 1] ?? 0) - 8} className="fill-slate-800 text-[14px] font-semibold">{shortMoney(thisYear[upTo - 1] ?? 0)}</text>
        {at !== null && (
          <g>
            <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="#94a3b8" strokeWidth={1} />
            {at < upTo && <circle cx={x(at)} cy={y(thisYear[at])} r={4} fill={C.thisYear} stroke="#fff" strokeWidth={2} />}
            {lastYear && <circle cx={x(at)} cy={y(lastYear[at])} r={4} fill={C.lastYear} stroke="#fff" strokeWidth={2} />}
          </g>
        )}
        {months.map((m, i) => (
          <rect key={m} x={x(i) - (W - L - R) / (months.length - 1) / 2} y={T} width={(W - L - R) / (months.length - 1)} height={H - T - B} fill="transparent" onMouseEnter={() => setAt(i)} />
        ))}
      </svg>
      {at !== null && (
        <p role="status" className="mt-1 text-sm text-slate-700">
          <strong>{new Date(`${months[at]}-15T12:00:00Z`).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</strong>: {at < upTo ? `${money(thisYear[at])} spent so far` : "not yet"}
          {lastYear && labels.lastYear ? ` · ${labels.lastYear}: ${money(lastYear[at])}` : ""}
        </p>
      )}
      <TableToggle label="spending by month">
        <table className="w-full min-w-[28rem] text-left">
          <thead><tr className="border-b border-slate-300"><th className="py-1.5 pr-3">Month</th><th className="py-1.5 pr-3">{labels.thisYear} (running total)</th>{lastYear && <th className="py-1.5 pr-3">{labels.lastYear}</th>}</tr></thead>
          <tbody>{months.map((m, i) => <tr key={m} className="border-b border-slate-200"><td className="py-1.5 pr-3">{mon(m)} {m.slice(0, 4)}</td><td className="py-1.5 pr-3 tabular-nums">{i < upTo ? money(thisYear[i]) : "—"}</td>{lastYear && <td className="py-1.5 pr-3 tabular-nums">{money(lastYear[i])}</td>}</tr>)}</tbody>
        </table>
      </TableToggle>
    </figure>
  );
}

function niceTicks(top: number) {
  const raw = top / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw) ?? raw;
  const out = [];
  for (let v = 0; v <= top; v += step) out.push(v);
  return out;
}
