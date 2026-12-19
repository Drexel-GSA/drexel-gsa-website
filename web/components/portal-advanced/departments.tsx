"use client";

import { useEffect, useState } from "react";
import { api, DEPARTMENTS, easternToday, photoUrl, type Deadline, type Me, type Member, type TrainingData } from "./api";
import { Awards, ProgramCards, type AwardsData } from "./awards";
import { DEPT_INFO, deptSlug } from "./dept-info";
import { BudgetBars } from "./finance-charts";
import { money, totalsFor, addTotals, type Budget, type Line, type Spend } from "./finance-rules";
import { Icon } from "./icons";
import { Avatar, hue } from "./look";
import { Button, Notice, Panel, useLoad } from "./ui";

/** "#departments/academic-affairs/funding" → ["academic-affairs", "funding"]. */
function fromHash(): [string | null, string | null] {
  const [, slug, tab] = window.location.hash.slice(1).split("/");
  return [slug ? decodeURIComponent(slug) : null, tab ?? null];
}

/** Every department, and each department's own page. */
export function Departments({ me, awardsEnabled = false }: { me: Me; awardsEnabled?: boolean }) {
  const roster = useLoad(() => api<{ members: Member[] }>("/members"));
  const [[slug, tab], setPlace] = useState<[string | null, string | null]>([null, null]);
  useEffect(() => {
    const on = () => setPlace(fromHash());
    on();
    window.addEventListener("hashchange", on);
    window.addEventListener("portal:hash", on);
    return () => {
      window.removeEventListener("hashchange", on);
      window.removeEventListener("portal:hash", on);
    };
  }, []);
  if (roster.error) return <Notice>{roster.error}</Notice>;
  if (!roster.data) return <p className="text-slate-600" role="status">Loading…</p>;
  const active = roster.data.members.filter((m) => m.active);
  const names = [...new Set([...DEPARTMENTS, ...active.flatMap((m) => (m.department ? [m.department] : []))])];
  const open = slug ? names.find((n) => deptSlug(n) === slug) : undefined;
  if (open) return <Department name={open} tab={tab} me={me} awardsEnabled={awardsEnabled} people={active.filter((m) => m.department === open)} />;

  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {names.map((d) => {
        const people = active.filter((m) => m.department === d);
        const c = hue(d);
        return (
          <li key={d}>
            <a href={`#departments/${deptSlug(d)}`} className="group block min-h-56 rounded-3xl p-6 transition hover:shadow-lg focus-visible:outline-3" style={{ background: c.tint }}>
              <h2 className="flex items-center justify-between gap-2 text-2xl font-semibold" style={{ color: c.deep }}>{d}<Icon name="arrow" className="size-5 opacity-60 transition group-hover:translate-x-1" /></h2>
              {DEPT_INFO[d] && <p className="mt-2 line-clamp-2 text-[0.95rem] text-slate-800">{DEPT_INFO[d].purpose}</p>}
              {people.length ? (
                <ul className="mt-5 space-y-3">
                  {people.map((p) => (
                    <li key={p.id} className="flex items-center gap-3">
                      <span className="rounded-full bg-white p-0.5"><Avatar name={p.name} department={d} photo={photoUrl(p)} /></span>
                      <span className="min-w-0"><span className="block font-semibold">{p.name}</span>{p.title && <span className="block text-[0.95rem]">{p.title}</span>}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-5">No one listed yet.</p>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

type FinanceView = { level: string; year: { label: string } | null; budgets: Budget[]; lines: Line[]; spend: Spend[] };

function Department({ name, tab, me, people, awardsEnabled }: { name: string; tab: string | null; me: Me; people: Member[]; awardsEnabled: boolean }) {
  const c = hue(name);
  const info = DEPT_INFO[name];
  const academic = name === "Academic Affairs" && awardsEnabled;
  const slug = deptSlug(name);
  const mine = me.department?.toLowerCase() === name.toLowerCase();
  const financeAll = me.role === "admin" || me.tools?.finance === "manage";
  const data = useLoad(async () => {
    const [finance, training, deadlines, awards] = await Promise.all([
      mine ? api<FinanceView>("/finance").catch(() => null) : financeAll ? api<FinanceView>(`/finance?as=${encodeURIComponent(name)}`).catch(() => null) : null,
      api<TrainingData>("/training").catch(() => null),
      api<{ deadlines: Deadline[] }>("/deadlines").catch(() => null),
      academic ? api<AwardsData>("/awards").catch(() => null) : null,
    ]);
    return { finance, training, deadlines: deadlines?.deadlines ?? [], awards };
  }, `${name}|${me.role}`);
  const tabs = academic ? [{ key: "", label: "Overview" }, { key: "funding", label: "Funding reviews" }] : [];
  const current = tab === "funding" && academic ? "funding" : "";

  return (
    <div className="space-y-6">
      <a href="#departments" className="inline-flex min-h-11 items-center gap-2 font-semibold text-drexel-blue hover:underline"><Icon name="arrow" className="size-4 rotate-180" />All departments</a>
      <header className="rounded-3xl p-6 sm:p-8" style={{ background: c.tint }}>
        <h2 className="text-[2.2rem] leading-tight font-semibold" style={{ color: c.deep }}>{name}</h2>
        {info && <p className="mt-2 max-w-3xl text-lg text-slate-800">{info.purpose}</p>}
        {info?.areas && <ul className="mt-4 flex flex-wrap gap-2">{info.areas.map((a) => <li key={a} className="rounded-full bg-white/80 px-3 py-1 text-sm font-semibold" style={{ color: c.deep }}>{a}</li>)}</ul>}
        {people.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-3">
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-2.5">
                <span className="rounded-full bg-white p-0.5"><Avatar name={p.name} department={name} photo={photoUrl(p)} size={36} /></span>
                <span className="text-[0.95rem]"><span className="block font-semibold">{p.name}</span>{p.title && <span className="block text-slate-700">{p.title}</span>}</span>
              </li>
            ))}
          </ul>
        )}
      </header>
      {tabs.length > 0 && (
        <div role="tablist" aria-label={`${name} sections`} className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <a key={t.key} role="tab" aria-selected={current === t.key} href={`#departments/${slug}${t.key ? `/${t.key}` : ""}`} className={`inline-flex min-h-11 items-center rounded-full px-4 font-semibold ${current === t.key ? "bg-drexel-navy text-white" : "bg-[#e6eef7] text-drexel-navy hover:bg-[#d3e1f0]"}`}>{t.label}</a>
          ))}
        </div>
      )}
      {current === "funding" ? (
        <Awards me={me} />
      ) : data.error ? (
        <Notice>{data.error}</Notice>
      ) : !data.data ? (
        <p role="status">Loading…</p>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {academic && data.data.awards && (
            <div className="xl:col-span-2">
              <Panel title={`Travel and health subsidies, ${data.data.awards.year}`} actions={<a href={`#departments/${slug}/funding`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-drexel-navy px-5 font-semibold text-white">Funding reviews<Icon name="arrow" className="size-4" /></a>}>
                <ProgramCards data={data.data.awards} />
                {(() => {
                  const waiting = data.data.awards.awards.filter((a) => a.status === "review");
                  const late = waiting.filter((a) => a.review_due && a.review_due < easternToday());
                  return waiting.length ? <p className="mt-3 font-semibold text-drexel-navy">{waiting.length} waiting for a GSA review{late.length ? `, ${late.length} past the InfoReady deadline` : ""}.</p> : null;
                })()}
              </Panel>
            </div>
          )}
          <MoneyPanel name={name} finance={data.data.finance} mine={mine} />
          <ComingUp name={name} deadlines={data.data.deadlines} />
          <TrainingPanel name={name} training={data.data.training} people={people} />
          {info && (
            <Panel title="What the department does">
              <ul className="list-disc space-y-1.5 pl-5 text-slate-800">{info.duties.map((d) => <li key={d}>{d}</li>)}</ul>
              <p className="mt-3 text-sm text-slate-600">From the department&apos;s working plan.</p>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}

function MoneyPanel({ name, finance, mine }: { name: string; finance: FinanceView | null; mine: boolean }) {
  if (!finance) return <Panel title="Money"><p className="text-slate-700">{mine ? "You don't have access to Finance." : `${name}'s budget is visible to the department, Finance and admins.`}</p></Panel>;
  if (!finance.year || !finance.budgets.length) return <Panel title="Money"><p className="text-slate-700">No {name} budget in Finance {finance.year ? `for ${finance.year.label} ` : ""}yet.</p></Panel>;
  const rows = finance.budgets.map((b) => ({ name: b.name, totals: totalsFor(b, finance.lines, finance.spend) }));
  const all = addTotals(rows.map((r) => r.totals));
  return (
    <Panel title={`Money, ${finance.year.label}`} actions={<Button variant="quiet" onClick={() => { if (!mine) sessionStorage.setItem("gsa-finance-preview", name); window.location.hash = "finance/fiscal"; }}>Open in Finance</Button>}>
      <p className="mb-4 text-slate-700"><strong className="text-drexel-navy">{money(all.left, true)}</strong> left of {money(all.allocated, true)} · {money(all.spent, true)} spent{all.committed ? `, ${money(all.committed, true)} approved` : ""}{all.requested ? `, ${money(all.requested, true)} waiting for Finance` : ""}.</p>
      <BudgetBars rows={rows} />
    </Panel>
  );
}

function ComingUp({ name, deadlines }: { name: string; deadlines: Deadline[] }) {
  const today = easternToday();
  const until = new Date(`${today}T12:00:00Z`);
  until.setUTCDate(until.getUTCDate() + 60);
  const end = until.toISOString().slice(0, 10);
  const soon = deadlines
    .filter((d) => d.department?.toLowerCase() === name.toLowerCase() && d.kind !== "holiday" && !d.done_at && d.due_on <= end && (d.due_on >= today || d.kind === "task" || d.kind === "deadline"))
    .sort((a, b) => a.due_on.localeCompare(b.due_on))
    .slice(0, 10);
  const day = (d: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  return (
    <Panel title="Coming up" actions={<a href="#calendar" className="inline-flex min-h-11 items-center font-semibold text-drexel-blue hover:underline">Calendar</a>}>
      {!soon.length ? <p className="text-slate-700">Nothing for {name} in the next 60 days.</p> : (
        <ul className="divide-y divide-slate-200">
          {soon.map((d) => (
            <li key={d.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
              <span><strong>{d.title}</strong><span className="text-sm text-slate-600"> · {d.kind === "task" ? "task" : d.kind ?? "date"}</span></span>
              <span className={`text-sm ${d.due_on < today ? "font-semibold text-red-800" : "text-slate-700"}`}>{d.due_on < today ? "Overdue, " : ""}{day(d.due_on)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function TrainingPanel({ name, training, people }: { name: string; training: TrainingData | null; people: Member[] }) {
  if (!training) return null;
  const forDept = training.modules.filter((m) => m.published !== false && (m.departments ?? "").split(",").map((x) => x.trim().toLowerCase()).includes(name.toLowerCase()));
  const everyone = training.modules.filter((m) => m.published !== false && !m.departments);
  const done = new Set(training.completed.map((c) => c.module_id));
  const ids = new Set(people.map((p) => p.id));
  const doneBy = (id: number) => (training.matrix ? training.matrix.completions.filter((c) => c.module_id === id && ids.has(c.member_id)).length : null);
  const row = (m: (typeof forDept)[number]) => {
    const n = doneBy(m.id);
    return (
      <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
        <span><strong>{m.title}</strong>{m.minutes ? <span className="text-sm text-slate-600"> · {m.minutes} min</span> : null}</span>
        <span className="text-sm text-slate-700">{n !== null && people.length ? `${n} of ${people.length} done` : done.has(m.id) ? "You've done it" : "Not done yet"}</span>
      </li>
    );
  };
  return (
    <Panel title="Training" actions={<a href="#training" className="inline-flex min-h-11 items-center font-semibold text-drexel-blue hover:underline">Training</a>}>
      {forDept.length ? (
        <>
          <p className="text-sm font-semibold text-slate-600">For {name}</p>
          <ul className="divide-y divide-slate-200">{forDept.map(row)}</ul>
        </>
      ) : <p className="text-slate-700">No modules just for {name} yet. Admins can add one in Training → Build training and choose the department.</p>}
      {everyone.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-semibold text-drexel-blue">Plus {everyone.length} for the whole board</summary>
          <ul className="divide-y divide-slate-200">{everyone.map(row)}</ul>
        </details>
      )}
    </Panel>
  );
}
