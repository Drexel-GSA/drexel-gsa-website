"use client";

import { useMemo, useState } from "react";
import { api, DEPARTMENTS, type Me } from "./api";
import { BudgetBars, SpendOverTime } from "./finance-charts";
import {
  addTotals,
  afterCuts,
  BUDGET_KINDS,
  fiscalLabel,
  fiscalMonths,
  LINE_CATEGORIES,
  lineActual,
  money,
  monthly,
  orgFlags,
  QUARTERS,
  SPEND_KINDS,
  SPEND_STATUSES,
  tierOf,
  totalsFor,
  type Budget,
  type BudgetKind,
  type Line,
  type Spend,
  type SpendStatus,
  type ToolLevel,
  type Totals,
} from "./finance-rules";
import { Icon } from "./icons";
import { Button, Field, inputCls, Notice, Panel, Sheet, td, th, useAction, useLoad } from "./ui";
import { book } from "./xlsx";

type Year = { id: number; label: string; starts_on: string; ends_on: string; awards_public?: number };
type BudgetRow = Budget & { sort: number; notes: string | null; year_id: number };
type LineRow = Line & { category: string | null; quarter: string | null; open_to_all: number | null; attendance: number | null; event_id: number | null; notes: string | null };
type SpendRow = Spend & { kind: string | null; item: string; vendor: string | null; pr_number: string | null; pr_date: string | null; receipt_key: string | null; receipt_name: string | null; notes: string | null; requested_by: string; decided_by: string | null; decision_note: string | null };
type OrgRow = { id: number; name: string; short: string | null; fund: string | null; active: number; tier: number | null; requested_cents: number | null; cut_pct: number | null; other_cut_cents: number | null; cut_reason: string | null; final_cents: number | null; raised_cents: number | null; spent_cents: number | null; reviewer: string | null; notes: string | null };
type RaisedRow = { id: number; source: string; amount_cents: number; received_on: string | null; notes: string | null };
type EventRow = { id: number; title: string; due_on: string; department: string | null };
type Data = { level: ToolLevel; preview?: { department: string; level: ToolLevel }; years: Year[]; year: Year | null; budgets: BudgetRow[]; lines: LineRow[]; spend: SpendRow[]; orgs: OrgRow[]; raised: RaisedRow[]; events: EventRow[]; all_budgets?: number };

const statusLook: Record<SpendStatus, string> = { requested: "bg-amber-100 text-amber-900", approved: "bg-sky-100 text-sky-900", paid: "bg-emerald-100 text-emerald-900", declined: "bg-slate-200 text-slate-700" };
const statusLabel = (s: SpendStatus) => SPEND_STATUSES.find((x) => x.key === s)!.label;
const day = (d: string | null) => (d ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`)) : "—");
const selCls = "min-h-11 max-w-full rounded-xl border border-slate-300 bg-white px-3 text-base";
const dollars = (c: number | null | undefined) => (c == null ? "" : String(c / 100));

/** Finance: budgets, spending requests, sponsored organizations and reports, as far as each person's level allows. */
/** The Tools page opens Finance as a department by leaving the department's name here. */
export const PREVIEW_KEY = "gsa-finance-preview";

export function Finance({ me }: { me: Me }) {
  const [yearId, setYearId] = useState<number | null>(null);
  const canPreview = me.role === "admin" || me.tools?.finance === "manage";
  const [as, setAs] = useState<string | null>(() => {
    if (typeof window === "undefined" || !canPreview) return null;
    const v = sessionStorage.getItem(PREVIEW_KEY);
    sessionStorage.removeItem(PREVIEW_KEY);
    return v;
  });
  const q = (year: number | null | undefined) => { const p = new URLSearchParams(); if (year) p.set("year", String(year)); if (as) p.set("as", as); const t = p.toString(); return `/finance${t ? `?${t}` : ""}`; };
  const [tab, setTab] = useState<"overview" | "budgets" | "spending" | "orgs" | "raised">("overview");
  const [sheet, setSheet] = useState<null | { kind: "spend"; row?: SpendRow; budgetId?: number; lineId?: number } | { kind: "line"; row?: LineRow; budgetId: number } | { kind: "budget"; row?: BudgetRow } | { kind: "org"; row?: OrgRow } | { kind: "raised" } | { kind: "year" }>(null);
  const d = useLoad(() => api<Data>(q(yearId)), `${yearId ?? ""}|${as ?? ""}`);
  const data = d.data;
  const prevYear = data?.year ? data.years.find((y) => y.starts_on < data.year!.starts_on) : undefined;
  const prev = useLoad(() => (prevYear ? api<Data>(q(prevYear.id)) : Promise.resolve(null)), `${prevYear?.id ?? "none"}|${as ?? ""}`);

  if (d.error) return <Notice>{d.error}</Notice>;
  if (!data) return <p role="status">Loading Finance…</p>;
  const previewing = !!data.preview;
  const seesAll = data.level === "manage";
  // While previewing, nothing can be changed: the page only shows what that department would see.
  const manage = seesAll && !previewing;
  const record = !previewing && (manage || data.level === "record");
  const levelText: Record<ToolLevel, string> = { none: "no access to Finance", see: "can see its own budget and spending", record: "can see its own budget, plan lines and ask for spending", manage: "manages every budget, like Finance" };
  const departments = [...new Set([...DEPARTMENTS.filter((x) => x !== "Finance"), ...data.budgets.map((b) => b.department).filter((x): x is string => !!x && x !== "Finance")])];
  const picker = canPreview && (
    <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
      See it as
      <select className={selCls} value={as ?? ""} onChange={(e) => { setAs(e.target.value || null); setTab("overview"); }}>
        <option value="">Myself</option>
        {departments.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </label>
  );
  const banner = data.preview && (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-drexel-navy px-5 py-4 text-white">
      <p><strong>You&apos;re seeing Finance as someone in {data.preview.department} would.</strong> {data.preview.department} {levelText[data.preview.level]}. Buttons that change things are hidden while you look.</p>
      <Button variant="quiet" onClick={() => setAs(null)}>Back to my view</Button>
    </div>
  );
  if (data.preview && data.level === "none") return <div className="space-y-6"><div className="flex flex-wrap gap-3">{picker}</div>{banner}<p className="text-slate-700">Someone in {data.preview.department} doesn&apos;t see Finance in their menu. Change that in Manage → Tools.</p></div>;
  const close = () => setSheet(null);
  const saved = () => (setSheet(null), d.reload());

  const tabs = [
    { key: "overview", label: "Overview" },
    { key: "budgets", label: "Budgets" },
    { key: "spending", label: `Spending${data.spend.some((s) => s.status === "requested") ? ` (${data.spend.filter((s) => s.status === "requested").length} waiting)` : ""}` },
    ...(seesAll ? [{ key: "orgs", label: "Organizations" }, { key: "raised", label: "Fundraising" }] : []),
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        {data.years.length > 0 && (
          <select aria-label="Fiscal year" className={`${selCls} font-semibold`} value={data.year?.id ?? ""} onChange={(e) => setYearId(Number(e.target.value))}>
            {data.years.map((y) => <option key={y.id} value={y.id}>{y.label} ({day(y.starts_on)} to {day(y.ends_on)})</option>)}
          </select>
        )}
        {manage && <Button variant="quiet" className="gap-2" onClick={() => setSheet({ kind: "year" })}><Icon name="plus" />New fiscal year</Button>}
        {record && data.year && data.budgets.length > 0 && <Button className="gap-2" onClick={() => setSheet({ kind: "spend" })}><Icon name="plus" />Ask for spending</Button>}
        {data.year && data.budgets.length > 0 && <Button variant="quiet" onClick={() => exportBook(data)}>Download as Excel</Button>}
        {manage && <NotionSync />}
        {picker}
      </div>
      {banner}
      {!seesAll && !previewing && (
        <p className="max-w-3xl text-slate-700">
          {data.level === "record" ? "You can plan your department's budget lines and ask for spending. Finance approves each request, adds the purchase request number and marks it paid." : "You can see your department's budget and spending."}
          {data.all_budgets && data.all_budgets > data.budgets.length ? " Other departments' budgets are visible to Finance." : ""}
        </p>
      )}
      {!data.year ? (
        <Panel title="No fiscal year yet">
          <p className="text-slate-700">{manage ? "Start with a fiscal year, then add the budgets for each department and fund." : "Finance hasn't set up a fiscal year yet."}</p>
        </Panel>
      ) : (
        <>
          <div role="tablist" aria-label="Finance sections" className="flex flex-wrap gap-2">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key as typeof tab)} className={`min-h-11 rounded-full px-4 font-semibold ${tab === t.key ? "bg-drexel-navy text-white" : "bg-[#e6eef7] text-drexel-navy hover:bg-[#d3e1f0]"}`}>{t.label}</button>
            ))}
          </div>
          {tab === "overview" && <Overview data={data} prev={prev.data ?? null} manage={seesAll} openSpend={(row) => !previewing && setSheet({ kind: "spend", row })} />}
          {tab === "budgets" && <Budgets data={data} manage={manage} record={record} me={me} setSheet={setSheet} />}
          {tab === "spending" && <Spending data={data} manage={manage} record={record} me={me} openSpend={(row) => !previewing && setSheet({ kind: "spend", row })} reload={d.reload} />}
          {tab === "orgs" && seesAll && <Orgs data={data} readOnly={previewing} open={(row) => setSheet({ kind: "org", row })} reload={d.reload} />}
          {tab === "raised" && seesAll && <Raised data={data} readOnly={previewing} add={() => setSheet({ kind: "raised" })} reload={d.reload} />}
        </>
      )}
      {sheet?.kind === "spend" && <SpendSheet data={data} me={me} manage={manage} row={sheet.row} budgetId={sheet.budgetId} lineId={sheet.lineId} onClose={close} onSaved={saved} />}
      {sheet?.kind === "line" && <LineSheet data={data} manage={manage} row={sheet.row} budgetId={sheet.budgetId} onClose={close} onSaved={saved} />}
      {sheet?.kind === "budget" && <BudgetSheet year={data.year!} row={sheet.row} onClose={close} onSaved={saved} />}
      {sheet?.kind === "org" && <OrgSheet year={data.year!} row={sheet.row} onClose={close} onSaved={saved} />}
      {sheet?.kind === "raised" && <RaisedSheet year={data.year!} onClose={close} onSaved={saved} />}
      {sheet?.kind === "year" && <YearSheet years={data.years} onClose={close} onSaved={(id) => (setSheet(null), setYearId(id), d.reload())} />}
    </div>
  );
}

// Overview ---------------------------------------------------------------------------------------------------------

function Overview({ data, prev, manage, openSpend }: { data: Data; prev: Data | null; manage: boolean; openSpend: (r: SpendRow) => void }) {
  const rows = data.budgets.map((b) => ({ name: b.name, totals: totalsFor(b, data.lines, data.spend) }));
  const all = addTotals(rows.map((r) => r.totals));
  const months = fiscalMonths(data.year!.starts_on);
  const thisYear = monthly(data.spend, months).map((m) => m.total);
  const prevMonths = prev?.year ? fiscalMonths(prev.year.starts_on) : null;
  const lastYear = prev && prevMonths ? monthly(prev.spend, prevMonths).map((m) => m.total) : null;
  const raised = data.raised.reduce((n, r) => n + r.amount_cents, 0);
  const waiting = data.spend.filter((s) => s.status === "requested");
  const tiles = [
    { label: "Allocated", value: all.allocated },
    { label: "Spent", value: all.spent },
    { label: "Approved, not paid", value: all.committed },
    { label: all.left < 0 ? "Over" : "Left", value: Math.abs(all.left), bad: all.left < 0 },
    ...(manage ? [{ label: "Raised", value: raised }] : []),
  ];
  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {tiles.map((t) => (
          <li key={t.label} className="rounded-3xl bg-[#f2f5f9] p-5">
            <p className="text-sm font-semibold text-slate-600">{t.label}</p>
            <p className={`mt-1 text-[1.45rem] font-semibold tabular-nums sm:text-[1.9rem] ${"bad" in t && t.bad ? "text-red-800" : "text-drexel-navy"}`}>{money(t.value, true)}</p>
          </li>
        ))}
      </ul>
      {waiting.length > 0 && (
        <section aria-labelledby="waiting-h" className="rounded-3xl bg-drexel-gold/25 p-5">
          <h2 id="waiting-h" className="text-xl font-semibold text-drexel-navy">{waiting.length === 1 ? "One request is" : `${waiting.length} requests are`} waiting for Finance ({money(waiting.reduce((n, s) => n + s.amount_cents, 0))})</h2>
          <ul className="mt-2 space-y-1">
            {waiting.slice(0, 5).map((s) => (
              <li key={s.id}><button type="button" className="text-left text-drexel-blue underline-offset-2 hover:underline" onClick={() => openSpend(s)}>{s.item}: {money(s.amount_cents)} from {data.budgets.find((b) => b.id === s.budget_id)?.name}</button></li>
            ))}
          </ul>
          {!manage && <p className="mt-2 text-sm text-slate-700">Finance will approve or ask about them.</p>}
        </section>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Budgets: used so far">
          {rows.length ? <BudgetBars rows={rows} /> : <p className="text-slate-700">No budgets yet.</p>}
        </Panel>
        <Panel title="Spending through the year">
          <SpendOverTime months={months} thisYear={thisYear} lastYear={lastYear} allocated={all.allocated} labels={{ thisYear: data.year!.label, lastYear: prev?.year?.label ?? null }} />
        </Panel>
      </div>
    </div>
  );
}

// Budgets ----------------------------------------------------------------------------------------------------------

type SetSheet = (s: { kind: "line"; row?: LineRow; budgetId: number } | { kind: "budget"; row?: BudgetRow } | { kind: "spend"; budgetId?: number; lineId?: number }) => void;

function Budgets({ data, manage, record, me, setSheet }: { data: Data; manage: boolean; record: boolean; me: Me; setSheet: SetSheet }) {
  const mayRecord = (b: BudgetRow) => manage || (record && !!me.department && b.department?.toLowerCase() === me.department.toLowerCase());
  return (
    <div className="space-y-5">
      {manage && <Button className="gap-2" onClick={() => setSheet({ kind: "budget" })}><Icon name="plus" />Add a budget</Button>}
      {!data.budgets.length && <p className="text-slate-700">No budgets for {data.year!.label} yet.</p>}
      {data.budgets.map((b) => {
        const t = totalsFor(b, data.lines, data.spend);
        const lines = data.lines.filter((l) => l.budget_id === b.id);
        return (
          <section key={b.id} aria-label={b.name} className="rounded-3xl bg-[#f2f5f9] p-5 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[1.45rem] font-semibold text-drexel-navy">{b.name}</h2>
                <p className="text-sm text-slate-600">{[BUDGET_KINDS.find((k) => k.key === b.kind)?.label, b.department].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {mayRecord(b) && <Button variant="quiet" onClick={() => setSheet({ kind: "line", budgetId: b.id })}>Plan a line</Button>}
                {mayRecord(b) && <Button variant="quiet" onClick={() => setSheet({ kind: "spend", budgetId: b.id })}>Ask for spending</Button>}
                {manage && <Button variant="quiet" onClick={() => setSheet({ kind: "budget", row: b })}>Edit</Button>}
              </div>
            </header>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[["Allocated", t.allocated], ["Planned", t.planned], ["Spent", t.spent], ["Approved, not paid", t.committed], [t.left < 0 ? "Over" : "Left", Math.abs(t.left)]].map(([k, v]) => (
                <div key={k as string} className="rounded-2xl bg-white px-4 py-3"><dt className="text-xs font-semibold text-slate-600">{k}</dt><dd className={`text-lg font-semibold tabular-nums ${k === "Over" ? "text-red-800" : "text-drexel-navy"}`}>{money(v as number, true)}</dd></div>
              ))}
            </dl>
            {lines.length > 0 && (
              <div className="mt-4 overflow-x-auto rounded-2xl bg-white">
                <table className="w-full min-w-[40rem] border-collapse">
                  <thead><tr><th className={th}>Line</th><th className={th}>When</th><th className={th}>Expected</th><th className={th}>Approved</th><th className={th}>Actual</th><th className={th}>Event</th></tr></thead>
                  <tbody>
                    {lines.map((l) => {
                      const actual = lineActual(l.id, data.spend);
                      const ev = data.events.find((e) => e.id === l.event_id);
                      return (
                        <tr key={l.id} className={mayRecord(b) ? "cursor-pointer hover:bg-slate-50" : ""} onClick={() => mayRecord(b) && setSheet({ kind: "line", row: l, budgetId: b.id })}>
                          <td className={td}><strong>{l.name}</strong>{l.category && <><br /><span className="text-sm text-slate-600">{l.category}</span></>}</td>
                          <td className={td}>{l.quarter ?? "—"}</td>
                          <td className={`${td} tabular-nums`}>{money(l.expected_cents)}</td>
                          <td className={`${td} tabular-nums`}>{money(l.approved_cents)}</td>
                          <td className={`${td} tabular-nums ${l.approved_cents != null && actual > l.approved_cents ? "font-semibold text-red-800" : ""}`}>{actual ? money(actual) : "—"}</td>
                          <td className={td}>{ev ? `${ev.title}, ${day(ev.due_on)}` : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

// Spending ---------------------------------------------------------------------------------------------------------

function Spending({ data, manage, record, me, openSpend, reload }: { data: Data; manage: boolean; record: boolean; me: Me; openSpend: (r: SpendRow) => void; reload: () => void }) {
  const [status, setStatus] = useState<"" | SpendStatus>(manage && data.spend.some((s) => s.status === "requested") ? "requested" : "");
  const [budget, setBudget] = useState(0);
  const act = useAction();
  const rows = data.spend.filter((s) => (!status || s.status === status) && (!budget || s.budget_id === budget));
  const quick = (s: SpendRow, body: Record<string, unknown>) => act.run(() => api(`/finance/spend/${s.id}`, { method: "PATCH", body }), reload);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Status" className={selCls} value={status} onChange={(e) => setStatus(e.target.value as SpendStatus | "")}>
          <option value="">Every status</option>
          {SPEND_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <select aria-label="Budget" className={selCls} value={budget} onChange={(e) => setBudget(Number(e.target.value))}>
          <option value={0}>Every budget</option>
          {data.budgets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <p className="self-center text-sm text-slate-600">{rows.length} {rows.length === 1 ? "entry" : "entries"}, {money(rows.reduce((n, s) => n + s.amount_cents, 0))}</p>
      </div>
      {act.error && <Notice>{act.error}</Notice>}
      {!rows.length && <p className="text-slate-700">{record ? "Nothing here. Use Ask for spending to send Finance a request." : "No spending recorded."}</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
          <table className="w-full min-w-[52rem] border-collapse">
            <thead><tr><th className={th}>Date</th><th className={th}>What</th><th className={th}>Budget</th><th className={th}>Amount</th><th className={th}>Status</th><th className={th}>PR</th><th className={th}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {rows.map((s) => {
                const b = data.budgets.find((x) => x.id === s.budget_id);
                const line = data.lines.find((l) => l.id === s.line_id);
                const mine = s.requested_by === me.email;
                return (
                  <tr key={s.id}>
                    <td className={`${td} whitespace-nowrap`}>{day(s.event_date ?? s.paid_on ?? s.created_at)}</td>
                    <td className={td}>
                      <button type="button" className="text-left font-semibold text-drexel-blue hover:underline" onClick={() => openSpend(s)}>{s.item}</button>
                      <br /><span className="text-sm text-slate-600">{[s.kind, s.vendor, line?.name].filter(Boolean).join(" · ")}{mine ? " · you asked" : ""}</span>
                    </td>
                    <td className={td}>{b?.name}</td>
                    <td className={`${td} tabular-nums`}>{money(s.amount_cents)}</td>
                    <td className={td}><span className={`rounded-full px-2.5 py-0.5 text-[0.82rem] font-semibold ${statusLook[s.status]}`}>{statusLabel(s.status)}</span>{s.decision_note && <><br /><span className="text-sm text-slate-600">{s.decision_note}</span></>}</td>
                    <td className={td}>{s.pr_number ?? "—"}{s.receipt_key && <><br /><a className="text-sm font-semibold text-drexel-blue underline" href={`/api/portal/advanced/finance/spend/${s.id}/receipt`} target="_blank" rel="noreferrer">Receipt</a></>}</td>
                    <td className={td}>
                      {manage && s.status === "requested" && (
                        <div className="flex flex-wrap gap-1.5">
                          <Button className="min-h-9 px-3" disabled={act.busy} onClick={() => void quick(s, { status: "approved" })}>Approve</Button>
                          <Button variant="quiet" className="min-h-9 px-3" disabled={act.busy} onClick={() => { const note = prompt("Why not? (shown to whoever asked)"); if (note !== null) void quick(s, { status: "declined", decision_note: note || null }); }}>Decline</Button>
                        </div>
                      )}
                      {manage && s.status === "approved" && <Button variant="quiet" className="min-h-9 px-3" disabled={act.busy} onClick={() => openSpend(s)}>Mark paid</Button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Organizations and fundraising ------------------------------------------------------------------------------------

function Orgs({ data, open, readOnly, reload }: { data: Data; open: (r?: OrgRow) => void; readOnly: boolean; reload: () => void }) {
  const final = (o: OrgRow) => o.final_cents ?? afterCuts(o);
  const pub = useAction();
  const isPublic = Boolean(data.year?.awards_public);
  const togglePublic = () => confirm(isPublic ? `Take ${data.year!.label}'s awards off the public website?` : `Show ${data.year!.label}'s awards on the public website? Only each organization's name, tier and award are shown.`)
    && void pub.run(() => api("/finance/years", { method: "PATCH", body: { id: data.year!.id, awards_public: !isPublic } }), reload);
  const sum = (f: (o: OrgRow) => number | null) => data.orgs.reduce((n, o) => n + (f(o) ?? 0), 0);
  const pool = data.budgets.find((b) => b.kind === "suborgs");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {!readOnly && <Button className="gap-2" onClick={() => open()}><Icon name="plus" />Add an organization</Button>}
        {!readOnly && data.orgs.length > 0 && <Button variant="quiet" disabled={pub.busy} onClick={togglePublic}>{isPublic ? "Shown on the website: hide" : "Show these awards on the website"}</Button>}
        {pub.error && <Notice>{pub.error}</Notice>}
        <p className="text-slate-700">
          {data.orgs.length} organizations · requested {money(sum((o) => o.requested_cents), true)} · allocated {money(sum(final), true)}
          {pool ? ` of ${money(pool.allocated_cents, true)} in ${pool.name}` : ""} · spent {money(sum((o) => o.spent_cents), true)}
        </p>
      </div>
      {pool && sum(final) > pool.allocated_cents && <Notice>Allocations add up to {money(sum(final) - pool.allocated_cents)} more than the {pool.name} budget.</Notice>}
      <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
        <table className="w-full min-w-[60rem] border-collapse">
          <thead><tr>{["Organization", "Tier", "Tier max", "Requested", "Cuts", "Allocated", "Spent", "Raised", "Reviewer"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {data.orgs.map((o) => {
              const f = orgFlags(o);
              const cut = o.requested_cents != null && final(o) != null ? Math.max(0, o.requested_cents - final(o)!) : 0;
              return (
                <tr key={o.id} className={readOnly ? "" : "cursor-pointer hover:bg-slate-50"} onClick={() => !readOnly && open(o)}>
                  <td className={td}><strong>{o.short ?? o.name}</strong>{o.short && <><br /><span className="text-sm text-slate-600">{o.name}</span></>}</td>
                  <td className={td}>{o.tier ?? "—"}</td>
                  <td className={`${td} tabular-nums`}>{money(tierOf(o.tier)?.max ?? null, true)}</td>
                  <td className={`${td} tabular-nums`}>{money(o.requested_cents, true)}</td>
                  <td className={`${td} tabular-nums`}>{cut ? `−${money(cut, true)}` : "—"}{o.cut_reason && <><br /><span className="text-xs text-slate-600">{o.cut_reason.slice(0, 60)}{o.cut_reason.length > 60 ? "…" : ""}</span></>}</td>
                  <td className={`${td} tabular-nums ${f.overMax ? "font-semibold text-red-800" : ""}`}>{money(final(o), true)}{f.overMax && <><br /><span className="text-xs">over tier max</span></>}</td>
                  <td className={`${td} tabular-nums`}>{money(o.spent_cents, true)}{final(o) && o.spent_cents != null ? <><br /><span className="text-xs text-slate-600">{f.spentPct}%</span></> : null}</td>
                  <td className={`${td} tabular-nums`}>{money(o.raised_cents, true)}{f.raisedOver10 && <><br /><span className="text-xs font-semibold text-emerald-800">over 10%</span></>}</td>
                  <td className={td}>{o.reviewer ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Raised({ data, add, reload, readOnly }: { data: Data; add: () => void; reload: () => void; readOnly: boolean }) {
  const act = useAction();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {!readOnly && <Button className="gap-2" onClick={add}><Icon name="plus" />Record money raised</Button>}
        <p className="text-slate-700">{money(data.raised.reduce((n, r) => n + r.amount_cents, 0))} raised in {data.year!.label}</p>
      </div>
      {act.error && <Notice>{act.error}</Notice>}
      <ul className="divide-y divide-slate-200 rounded-3xl bg-white ring-1 ring-slate-200">
        {data.raised.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <span className="min-w-0 flex-1"><strong>{r.source}</strong>{r.notes && <span className="text-slate-600"> · {r.notes}</span>}</span>
            <span className="text-sm text-slate-600">{day(r.received_on)}</span>
            <span className="font-semibold tabular-nums">{money(r.amount_cents)}</span>
            {!readOnly && <Button variant="quiet" className="min-h-9 px-3" disabled={act.busy} onClick={() => confirm(`Delete ${r.source}?`) && void act.run(() => api(`/finance/raised/${r.id}`, { method: "DELETE" }), reload)}>Delete</Button>}
          </li>
        ))}
        {!data.raised.length && <li className="px-5 py-4 text-slate-700">Nothing recorded yet.</li>}
      </ul>
    </div>
  );
}

// Sheets -----------------------------------------------------------------------------------------------------------

function SpendSheet({ data, me, manage, row, budgetId, lineId, onClose, onSaved }: { data: Data; me: Me; manage: boolean; row?: SpendRow; budgetId?: number; lineId?: number; onClose: () => void; onSaved: () => void }) {
  const mine = (b: BudgetRow) => manage || (!!me.department && b.department?.toLowerCase() === me.department.toLowerCase());
  const usable = data.budgets.filter(mine);
  const editable = !row || manage || (row.status === "requested" && usable.some((b) => b.id === row.budget_id));
  const [f, setF] = useState({
    budget_id: row?.budget_id ?? budgetId ?? usable[0]?.id ?? 0,
    line_id: row?.line_id ?? lineId ?? 0,
    event_id: row?.event_id ?? 0,
    item: row?.item ?? "",
    kind: row?.kind ?? "",
    vendor: row?.vendor ?? "",
    amount: dollars(row?.amount_cents),
    event_date: row?.event_date ?? "",
    notes: row?.notes ?? "",
    status: (row?.status ?? "requested") as SpendStatus,
    pr_number: row?.pr_number ?? "",
    pr_date: row?.pr_date ?? "",
    paid_on: row?.paid_on ?? "",
    decision_note: row?.decision_note ?? "",
  });
  const act = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const lines = data.lines.filter((l) => l.budget_id === Number(f.budget_id));
  const budget = data.budgets.find((b) => b.id === Number(f.budget_id));
  const t = budget ? totalsFor(budget, data.lines, data.spend.filter((s) => s.id !== row?.id)) : null;

  const save = () =>
    act.run(async () => {
      const body: Record<string, unknown> = {
        budget_id: Number(f.budget_id), line_id: Number(f.line_id) || null, event_id: Number(f.event_id) || null, item: f.item, kind: f.kind || null, vendor: f.vendor || null, amount: f.amount, event_date: f.event_date || null, notes: f.notes || null,
      };
      if (manage) Object.assign(body, { status: f.status, pr_number: f.pr_number || null, pr_date: f.pr_date || null, paid_on: f.status === "paid" ? f.paid_on || null : null, decision_note: f.decision_note || null });
      if (row && !manage) delete body.budget_id;
      if (row) await api<{ spend: SpendRow }>(`/finance/spend/${row.id}`, { method: "PATCH", body });
      else await api<{ spend: SpendRow }>("/finance/spend", { method: "POST", body });
    }, onSaved);
  const remove = () => row && confirm("Delete this entry?") && act.run(() => api(`/finance/spend/${row.id}`, { method: "DELETE" }), onSaved);

  return (
    <Sheet label={row ? "Spending" : "Ask for spending"} onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">{row ? row.item : manage ? "Record spending" : "Ask for spending"}</h2>
        {!row && !manage && <p className="text-slate-700">Finance gets your request, approves it, raises the purchase request and marks it paid. It counts against the budget once approved.</p>}
        {row && <p className="text-sm text-slate-600">Asked by {row.requested_by}{row.decided_by ? ` · ${statusLabel(row.status).toLowerCase()} by ${row.decided_by}` : ""}</p>}
        <fieldset disabled={!editable} className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Budget">
              <select className={inputCls} value={f.budget_id} onChange={(e) => setF({ ...f, budget_id: Number(e.target.value), line_id: 0 })} disabled={!!row && !manage}>
                {(row && !manage ? data.budgets : usable).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Budget line (optional)">
              <select className={inputCls} value={f.line_id} onChange={(e) => setF({ ...f, line_id: Number(e.target.value) })}>
                <option value={0}>None</option>
                {lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </Field>
          </div>
          {t && <p className="text-sm text-slate-600">{budget!.name}: {money(t.left)} left of {money(t.allocated)}{t.requested ? `, ${money(t.requested)} waiting for Finance` : ""}.</p>}
          <Field label="What it's for"><input className={inputCls} value={f.item} onChange={set("item")} maxLength={200} placeholder="Food for the Winter Chill (60 people)" /></Field>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Amount ($)"><input className={inputCls} inputMode="decimal" value={f.amount} onChange={set("amount")} placeholder="450.00" /></Field>
            <Field label="Type"><select className={inputCls} value={f.kind} onChange={set("kind")}><option value="">Choose</option>{SPEND_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
            <Field label="Vendor (optional)"><input className={inputCls} value={f.vendor} onChange={set("vendor")} maxLength={120} /></Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Calendar event (optional)">
              <select className={inputCls} value={f.event_id} onChange={(e) => { const ev = data.events.find((x) => x.id === Number(e.target.value)); setF({ ...f, event_id: Number(e.target.value), event_date: f.event_date || ev?.due_on || "" }); }}>
                <option value={0}>None</option>
                {data.events.map((e) => <option key={e.id} value={e.id}>{e.title}, {day(e.due_on)}</option>)}
              </select>
            </Field>
            <Field label="Needed by or event date"><input type="date" className={inputCls} value={f.event_date} onChange={set("event_date")} /></Field>
          </div>
          <Field label="Notes (optional)"><textarea className={`${inputCls} min-h-20`} value={f.notes} onChange={set("notes")} maxLength={2000} placeholder="Quote attached; order by Jan 8 for delivery." /></Field>
          <p className="text-sm text-slate-600">Keep receipts in the approved university system; uploads are disabled here.</p>
        </fieldset>
        {manage && (
          <fieldset className="space-y-4 rounded-3xl bg-[#f2f5f9] p-5">
            <legend className="sr-only">Finance</legend>
            <p className="font-semibold text-drexel-navy">Finance</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Status"><select className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as SpendStatus, paid_on: e.target.value === "paid" && !f.paid_on ? new Date().toISOString().slice(0, 10) : f.paid_on })}>{SPEND_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
              <Field label="PR number"><input className={inputCls} value={f.pr_number} onChange={set("pr_number")} maxLength={40} /></Field>
              <Field label="PR date"><input type="date" className={inputCls} value={f.pr_date} onChange={set("pr_date")} /></Field>
              {f.status === "paid" && <Field label="Paid on"><input type="date" className={inputCls} value={f.paid_on} onChange={set("paid_on")} /></Field>}
            </div>
            <Field label="Note to whoever asked (optional)"><input className={inputCls} value={f.decision_note} onChange={set("decision_note")} maxLength={1000} /></Field>
          </fieldset>
        )}
        {!editable && <p className="text-sm text-slate-600">Finance has decided on this, so it can&apos;t be changed here.</p>}
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          {(editable || manage) && <Button disabled={act.busy || !f.item.trim() || !f.amount || !f.budget_id} onClick={save}>{act.busy ? "Saving…" : row ? "Save" : manage ? "Record it" : "Send to Finance"}</Button>}
          <Button variant="quiet" onClick={onClose}>Close</Button>
          {row && (manage || (row.status === "requested" && row.requested_by === me.email)) && <Button variant="danger" disabled={act.busy} onClick={() => void remove()}>Delete</Button>}
        </div>
      </div>
    </Sheet>
  );
}

function LineSheet({ data, manage, row, budgetId, onClose, onSaved }: { data: Data; manage: boolean; row?: LineRow; budgetId: number; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: row?.name ?? "", category: row?.category ?? "", quarter: row?.quarter ?? "", attendance: row?.attendance?.toString() ?? "", expected: dollars(row?.expected_cents), approved: dollars(row?.approved_cents), event_id: row?.event_id ?? 0, open_to_all: row?.open_to_all !== 0, notes: row?.notes ?? "" });
  const act = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    act.run(() => {
      const body: Record<string, unknown> = { name: f.name, category: f.category || null, quarter: f.quarter || null, attendance: f.attendance ? Number(f.attendance) : null, expected: f.expected || null, event_id: Number(f.event_id) || null, open_to_all: f.open_to_all, notes: f.notes || null };
      if (manage) body.approved = f.approved || null;
      return row ? api(`/finance/lines/${row.id}`, { method: "PATCH", body }) : api("/finance/lines", { method: "POST", body: { ...body, budget_id: budgetId } });
    }, onSaved);
  return (
    <Sheet label="Budget line" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">{row ? row.name : "Plan a budget line"}</h2>
        <p className="text-slate-700">{data.budgets.find((b) => b.id === budgetId)?.name}. One line per event or purchase: what you expect it to cost, and{manage ? "" : " later"} what Finance approves.</p>
        <Field label="Name"><input className={inputCls} value={f.name} onChange={set("name")} maxLength={120} placeholder="Winter Chill" /></Field>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Category"><select className={inputCls} value={f.category} onChange={set("category")}><option value="">Choose</option>{LINE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Quarter"><select className={inputCls} value={f.quarter} onChange={set("quarter")}><option value="">Choose</option>{QUARTERS.map((q) => <option key={q}>{q}</option>)}</select></Field>
          <Field label="Expected attendance"><input className={inputCls} inputMode="numeric" value={f.attendance} onChange={set("attendance")} /></Field>
          <Field label="Expected cost ($)"><input className={inputCls} inputMode="decimal" value={f.expected} onChange={set("expected")} /></Field>
          <Field label={manage ? "Approved ($)" : "Approved (set by Finance)"}><input className={inputCls} inputMode="decimal" value={f.approved} onChange={set("approved")} disabled={!manage} /></Field>
        </div>
        <Field label="Calendar event (optional)">
          <select className={inputCls} value={f.event_id} onChange={(e) => setF({ ...f, event_id: Number(e.target.value) })}>
            <option value={0}>None</option>
            {data.events.map((e) => <option key={e.id} value={e.id}>{e.title}, {day(e.due_on)}</option>)}
          </select>
        </Field>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" checked={f.open_to_all} onChange={(e) => setF({ ...f, open_to_all: e.target.checked })} />Open to all graduate students</label>
        <Field label="Notes (optional)"><textarea className={`${inputCls} min-h-20`} value={f.notes} onChange={set("notes")} maxLength={1000} /></Field>
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy || !f.name.trim()} onClick={save}>{act.busy ? "Saving…" : "Save"}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          {row && <Button variant="danger" disabled={act.busy} onClick={() => confirm("Delete this line? Spending tied to it stays, without the line.") && void act.run(() => api(`/finance/lines/${row.id}`, { method: "DELETE" }), onSaved)}>Delete</Button>}
        </div>
      </div>
    </Sheet>
  );
}

function BudgetSheet({ year, row, onClose, onSaved }: { year: Year; row?: BudgetRow; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: row?.name ?? "", department: row?.department ?? "", kind: (row?.kind ?? "department") as BudgetKind, allocated: dollars(row?.allocated_cents), sort: String(row?.sort ?? 0), notes: row?.notes ?? "" });
  const act = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    act.run(() => {
      const body = { name: f.name, department: f.department || null, kind: f.kind, allocated: f.allocated || "0", sort: Number(f.sort) || 0, notes: f.notes || null };
      return row ? api(`/finance/budgets/${row.id}`, { method: "PATCH", body }) : api("/finance/budgets", { method: "POST", body: { ...body, year_id: year.id } });
    }, onSaved);
  return (
    <Sheet label="Budget" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">{row ? `Edit ${row.name}` : `Add a budget to ${year.label}`}</h2>
        <Field label="Name"><input className={inputCls} value={f.name} onChange={set("name")} maxLength={80} placeholder="Student Life" /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Kind"><select className={inputCls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as BudgetKind })}>{BUDGET_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select></Field>
          <Field label="Department that uses it">
            <select className={inputCls} value={f.department} onChange={set("department")}><option value="">Finance only</option>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select>
          </Field>
          <Field label="Allocated ($)"><input className={inputCls} inputMode="decimal" value={f.allocated} onChange={set("allocated")} /></Field>
          <Field label="Order in lists"><input className={inputCls} inputMode="numeric" value={f.sort} onChange={set("sort")} /></Field>
        </div>
        <p className="text-sm text-slate-600">The department sees this budget and can ask to spend from it. Set-aside funds such as Travel Subsidy can belong to a department too.</p>
        <Field label="Notes (optional)"><textarea className={`${inputCls} min-h-20`} value={f.notes} onChange={set("notes")} maxLength={1000} /></Field>
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy || !f.name.trim()} onClick={save}>{act.busy ? "Saving…" : "Save"}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          {row && <Button variant="danger" disabled={act.busy} onClick={() => confirm(`Delete the ${row.name} budget and its lines?`) && void act.run(() => api(`/finance/budgets/${row.id}`, { method: "DELETE" }), onSaved)}>Delete</Button>}
        </div>
      </div>
    </Sheet>
  );
}

function OrgSheet({ year, row, onClose, onSaved }: { year: Year; row?: OrgRow; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: row?.name ?? "", short: row?.short ?? "", fund: row?.fund ?? "", tier: row?.tier?.toString() ?? "", requested: dollars(row?.requested_cents), cut_pct: row?.cut_pct?.toString() ?? "", other_cut: dollars(row?.other_cut_cents), cut_reason: row?.cut_reason ?? "", final: dollars(row?.final_cents), spent: dollars(row?.spent_cents), raised: dollars(row?.raised_cents), reviewer: row?.reviewer ?? "", notes: row?.notes ?? "" });
  const act = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const computed = useMemo(() => afterCuts({ requested_cents: f.requested ? Math.round(Number(f.requested.replace(/[$,]/g, "")) * 100) : null, cut_pct: f.cut_pct ? Number(f.cut_pct) : null, other_cut_cents: f.other_cut ? Math.round(Number(f.other_cut.replace(/[$,]/g, "")) * 100) : null }), [f.requested, f.cut_pct, f.other_cut]);
  const max = tierOf(Number(f.tier))?.max ?? null;
  const save = () =>
    act.run(() => {
      const body = { year_id: year.id, name: f.name, short: f.short || null, fund: f.fund || null, tier: f.tier ? Number(f.tier) : null, requested: f.requested || null, cut_pct: f.cut_pct || null, other_cut: f.other_cut || null, cut_reason: f.cut_reason || null, final: f.final || null, spent: f.spent || null, raised: f.raised || null, reviewer: f.reviewer || null, notes: f.notes || null };
      return row ? api(`/finance/orgs/${row.id}`, { method: "PATCH", body }) : api("/finance/orgs", { method: "POST", body });
    }, onSaved);
  return (
    <Sheet label="Sponsored organization" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">{row ? row.name : `Add an organization to ${year.label}`}</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Name" className="sm:col-span-3"><input className={inputCls} value={f.name} onChange={set("name")} maxLength={150} /></Field>
          <Field label="Short name"><input className={inputCls} value={f.short} onChange={set("short")} maxLength={30} /></Field>
          <Field label="Fund number"><input className={inputCls} value={f.fund} onChange={set("fund")} maxLength={30} /></Field>
          <Field label="Tier"><select className={inputCls} value={f.tier} onChange={set("tier")}><option value="">—</option>{[1, 2, 3, 4, 5].map((t) => <option key={t} value={t}>Tier {t}{tierOf(t)?.max ? ` (up to ${money(tierOf(t)!.max, true)})` : ""}</option>)}</select></Field>
          <Field label="Requested ($)"><input className={inputCls} inputMode="decimal" value={f.requested} onChange={set("requested")} /></Field>
          <Field label="Cut (%)"><input className={inputCls} inputMode="decimal" value={f.cut_pct} onChange={set("cut_pct")} placeholder="2" /></Field>
          <Field label="Other cuts ($)"><input className={inputCls} inputMode="decimal" value={f.other_cut} onChange={set("other_cut")} /></Field>
        </div>
        <Field label="Why it was cut (optional)"><textarea className={`${inputCls} min-h-16`} value={f.cut_reason} onChange={set("cut_reason")} maxLength={1000} /></Field>
        <p className="text-sm text-slate-700">After cuts: <strong>{money(computed)}</strong>{max != null && computed != null && computed > max ? <span className="font-semibold text-red-800"> · over the tier maximum of {money(max, true)}</span> : null}. Leave Allocated blank to use this amount.</p>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Allocated ($, if different)"><input className={inputCls} inputMode="decimal" value={f.final} onChange={set("final")} /></Field>
          <Field label="Spent ($)"><input className={inputCls} inputMode="decimal" value={f.spent} onChange={set("spent")} /></Field>
          <Field label="Raised ($)"><input className={inputCls} inputMode="decimal" value={f.raised} onChange={set("raised")} /></Field>
          <Field label="Reviewed by"><input className={inputCls} value={f.reviewer} onChange={set("reviewer")} maxLength={100} /></Field>
        </div>
        <Field label="Notes (optional)"><textarea className={`${inputCls} min-h-16`} value={f.notes} onChange={set("notes")} maxLength={1000} /></Field>
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy || !f.name.trim()} onClick={save}>{act.busy ? "Saving…" : "Save"}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          {row && <Button variant="danger" disabled={act.busy} onClick={() => confirm(`Take ${row.name} out of ${year.label}?`) && void act.run(() => api(`/finance/orgs/${row.id}?year=${year.id}`, { method: "DELETE" }), onSaved)}>Remove from {year.label}</Button>}
        </div>
      </div>
    </Sheet>
  );
}

function RaisedSheet({ year, onClose, onSaved }: { year: Year; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ source: "", amount: "", received_on: "", notes: "" });
  const act = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Sheet label="Money raised" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">Record money raised</h2>
        <Field label="From"><input className={inputCls} value={f.source} onChange={set("source")} maxLength={150} placeholder="Ski trip guest tickets" /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Amount ($)"><input className={inputCls} inputMode="decimal" value={f.amount} onChange={set("amount")} /></Field>
          <Field label="Received on"><input type="date" className={inputCls} value={f.received_on} onChange={set("received_on")} /></Field>
        </div>
        <Field label="Notes (optional)"><input className={inputCls} value={f.notes} onChange={set("notes")} maxLength={1000} /></Field>
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy || !f.source.trim() || !f.amount} onClick={() => act.run(() => api("/finance/raised", { method: "POST", body: { year_id: year.id, ...f, received_on: f.received_on || null, notes: f.notes || null } }), onSaved)}>Save</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Sheet>
  );
}

function YearSheet({ years, onClose, onSaved }: { years: Year[]; onClose: () => void; onSaved: (id: number) => void }) {
  const next = (() => {
    const latest = years[0]?.label ? Number(years[0].label.slice(2)) + 1 : Number(fiscalLabel(new Date().toISOString().slice(0, 10)).slice(2));
    return `FY${String(latest).padStart(2, "0")}`;
  })();
  const [label, setLabel] = useState(next);
  const [copy, setCopy] = useState(years[0]?.id ?? 0);
  const act = useAction();
  return (
    <Sheet label="New fiscal year" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">New fiscal year</h2>
        <p className="text-slate-700">Fiscal years run from July 1 to June 30. FY27 is July 2026 to June 2027.</p>
        <Field label="Year"><input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value.toUpperCase())} maxLength={4} /></Field>
        {years.length > 0 && (
          <Field label="Start from">
            <select className={inputCls} value={copy} onChange={(e) => setCopy(Number(e.target.value))}>
              <option value={0}>Nothing: empty budgets</option>
              {years.map((y) => <option key={y.id} value={y.id}>A copy of {y.label}&apos;s budgets and organizations</option>)}
            </select>
          </Field>
        )}
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy} onClick={() => act.run(() => api<{ year: Year }>("/finance/years", { method: "POST", body: { label, copy_from: copy || undefined } }), (r) => onSaved(r.year.id))}>Create {label}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Sheet>
  );
}

// Export -----------------------------------------------------------------------------------------------------------

function exportBook(data: Data) {
  const m = (c: number | null | undefined) => (c == null ? "" : (c / 100).toFixed(2));
  const budgetName = (id: number) => data.budgets.find((b) => b.id === id)?.name ?? "";
  const totals = data.budgets.map((b) => ({ b, t: totalsFor(b, data.lines, data.spend) }));
  const sheets = [
    { name: "Summary", header: ["Budget", "Department", "Allocated", "Planned", "Approved lines", "Spent", "Approved, not paid", "Waiting", "Left"], rows: totals.map(({ b, t }: { b: BudgetRow; t: Totals }) => [b.name, b.department ?? "", m(t.allocated), m(t.planned), m(t.approved), m(t.spent), m(t.committed), m(t.requested), m(t.left)]), widths: [28, 20, 12, 12, 14, 12, 16, 12, 12] },
    { name: "Spending", header: ["Date", "Budget", "Line", "Type", "Item", "Vendor", "Amount", "Status", "PR number", "PR date", "Paid on", "Asked by", "Receipt"], rows: data.spend.map((s) => [s.event_date ?? s.paid_on ?? s.created_at.slice(0, 10), budgetName(s.budget_id), data.lines.find((l) => l.id === s.line_id)?.name ?? "", s.kind ?? "", s.item, s.vendor ?? "", m(s.amount_cents), statusLabel(s.status), s.pr_number ?? "", s.pr_date ?? "", s.paid_on ?? "", s.requested_by, s.receipt_name ?? ""]), widths: [12, 20, 20, 14, 36, 18, 12, 11, 12, 12, 12, 26, 24] },
    { name: "Budget lines", header: ["Budget", "Line", "Category", "Quarter", "Attendance", "Expected", "Approved", "Actual"], rows: data.lines.map((l) => [budgetName(l.budget_id), l.name, l.category ?? "", l.quarter ?? "", l.attendance?.toString() ?? "", m(l.expected_cents), m(l.approved_cents), m(lineActual(l.id, data.spend))]), widths: [20, 34, 22, 10, 11, 12, 12, 12] },
  ];
  if (data.orgs.length) sheets.push({ name: "Organizations", header: ["Organization", "Short", "Fund", "Tier", "Requested", "Cut %", "Other cuts", "Allocated", "Spent", "Raised", "Reviewer", "Why cut"], rows: data.orgs.map((o) => [o.name, o.short ?? "", o.fund ?? "", o.tier?.toString() ?? "", m(o.requested_cents), o.cut_pct?.toString() ?? "", m(o.other_cut_cents), m(o.final_cents ?? afterCuts(o)), m(o.spent_cents), m(o.raised_cents), o.reviewer ?? "", o.cut_reason ?? ""]), widths: [40, 12, 10, 6, 12, 7, 11, 12, 12, 12, 14, 40] });
  if (data.raised.length) sheets.push({ name: "Fundraising", header: ["From", "Amount", "Received", "Notes"], rows: data.raised.map((r) => [r.source, m(r.amount_cents), r.received_on ?? "", r.notes ?? ""]), widths: [34, 12, 12, 40] });
  const blob = new Blob([book(sheets) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `GSA finance ${data.year!.label}.xlsx` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

type NotionStatus = { connected: boolean; last: { created: number; updated: number; unchanged: number; missing: string[]; problems: string[]; at: string } | null; error: string | null };

/** Finance managers send spending requests to the Spending database in Notion. Hidden until it is connected. */
function NotionSync() {
  const st = useLoad(() => api<NotionStatus>("/finance/notion"));
  const act = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  if (!st.data?.connected) return null;
  const last = st.data.last;
  const run = () => act.run(
    () => api<{ ran: boolean; result?: NotionStatus["last"]; error?: string }>("/finance/notion", { method: "POST" }),
    (r) => {
      const x = r.result;
      setMsg(x ? `Sent to Notion: ${x.created} new, ${x.updated} updated${x.problems.length ? `, ${x.problems.length} couldn't be sent` : ""}.${x.missing.length ? ` Notion has no column for: ${x.missing.join(", ")}.` : ""}` : r.error ?? "Nothing was sent.");
      st.reload();
    },
  );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button variant="quiet" disabled={act.busy} onClick={run} title={last ? `Last sent ${new Date(last.at).toLocaleString()}` : "Not sent yet"}>{act.busy ? "Sending…" : "Send to Notion"}</Button>
      {(act.error || msg || st.data.error) && <span className="text-sm text-slate-700" role="status">{act.error ?? msg ?? `Last try failed: ${st.data.error}`}</span>}
    </span>
  );
}
