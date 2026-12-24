"use client";

import { useEffect, useState } from "react";

type Year = { label: string; starts_on: string; total_cents: number; orgs: { name: string; short: string | null; tier: number | null; award_cents: number }[] };

const money = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100);
const span = (y: Year) => { const s = Number(y.starts_on.slice(0, 4)); return `July ${s} – June ${s + 1}`; };

/** Past sponsored-organization awards, from the portal (only years Finance has made public). */
export function SponsoredAwards() {
  const [years, setYears] = useState<Year[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState(0);
  useEffect(() => {
    fetch("/api/suborg-awards").then((r) => (r.ok ? r.json() : Promise.reject())).then((d: { years: Year[] }) => setYears(d.years)).catch(() => { setFailed(true); setYears([]); });
  }, []);
  if (!years) return <p className="text-slate-600" role="status">Loading awards…</p>;
  if (!years.length) return <p className="max-w-prose text-[1.0625rem] text-slate-700">{failed ? "Awards couldn't be loaded right now. Try again later." : "No awards have been published yet. Check back after this year's allocations."}</p>;
  const y = years[Math.min(pick, years.length - 1)];
  const tiers = [...new Set(y.orgs.map((o) => o.tier))].sort((a, b) => (a ?? 99) - (b ?? 99));
  return (
    <div className="space-y-8">
      {years.length > 1 && (
        <div role="tablist" aria-label="Fiscal year" className="flex flex-wrap gap-2">
          {years.map((x, i) => (
            <button key={x.label} type="button" role="tab" aria-selected={i === pick} onClick={() => setPick(i)}
              className={`min-h-11 px-5 font-semibold ${i === pick ? "bg-drexel-navy text-white" : "border border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy"}`}>{x.label}</button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-4 border-drexel-gold pb-4">
        <div>
          <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">{span(y)}</p>
          <h2 className="mt-2 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none text-drexel-navy">{y.label} awards</h2>
        </div>
        <p className="text-lg text-slate-700"><strong className="text-drexel-navy">{y.orgs.length}</strong> organizations · <strong className="text-drexel-navy">{money(y.total_cents)}</strong> awarded</p>
      </div>
      {tiers.map((t) => (
        <section key={String(t)} aria-label={t ? `Tier ${t}` : "No tier"}>
          <h3 className="text-2xl text-drexel-navy">{t ? `Tier ${t}` : "Other"}</h3>
          <div className="mt-3 overflow-x-auto border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left">
              <thead className="bg-canvas text-sm text-slate-600"><tr><th scope="col" className="px-4 py-3 font-semibold">Organization</th><th scope="col" className="px-4 py-3 text-right font-semibold">Award</th></tr></thead>
              <tbody>
                {y.orgs.filter((o) => o.tier === t).map((o) => (
                  <tr key={o.name} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-semibold text-drexel-navy">{o.name}{o.short && o.short !== o.name ? <span className="ml-2 font-normal text-slate-500">{o.short}</span> : null}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{money(o.award_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
