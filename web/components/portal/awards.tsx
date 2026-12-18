"use client";

import { useState } from "react";
import { api, easternToday, type Me } from "./api";
import {
  AWARD_STATUSES,
  COLLEGES,
  dueState,
  LEVELS,
  programOf,
  programTotals,
  PROGRAMS,
  RUBRIC,
  RUBRIC_MAX,
  scoreTotal,
  type AwardStatus,
  type Scores,
} from "./award-rules";
import { atLeast, money, pct, type ToolLevel } from "./finance-rules";
import { Icon } from "./icons";
import { Button, Field, inputCls, Notice, Panel, Sheet, td, th, useAction, useLoad } from "./ui";
import { book } from "./xlsx";

export type AwardRow = {
  id: number;
  program: string;
  year_label: string;
  infoready: string | null;
  received_on: string;
  review_due: string | null;
  reviewer_id: number | null;
  reviewer_name: string | null;
  status: AwardStatus;
  requested_cents: number | null;
  college: string | null;
  level: string | null;
  conference: string | null;
  location: string | null;
  travel_start: string | null;
  travel_end: string | null;
  scores: string | null;
  recommendation: "approve" | "deny" | null;
  recommended_cents: number | null;
  review_note: string | null;
  amount_cents: number | null;
  decided_on: string | null;
  spend_id: number | null;
  notes: string | null;
};
type ProgramYear = { key: string; allocation_cents: number; cap_cents: number; budget_id: number | null; budget: { id: number; name: string; allocated_cents: number; label: string } | null };
type Person = { id: number; name: string; department: string | null };
export type AwardsData = { level: ToolLevel; year: string; years: string[]; programs: ProgramYear[]; rota: (Person & { program: string })[]; awards: AwardRow[]; members: Person[]; budgets: { id: number; name: string; allocated_cents: number }[] };

const day = (d: string | null) => (d ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`)) : "—");
const dollars = (c: number | null | undefined) => (c == null ? "" : String(c / 100));
const statusLook: Record<AwardStatus, string> = { review: "bg-amber-100 text-amber-900", reviewed: "bg-sky-100 text-sky-900", awarded: "bg-emerald-100 text-emerald-900", denied: "bg-slate-200 text-slate-700", withdrawn: "bg-slate-100 text-slate-600" };
const statusLabel = (s: AwardStatus) => AWARD_STATUSES.find((x) => x.key === s)!.label;
const selCls = "min-h-11 max-w-full rounded-xl border border-slate-300 bg-white px-3 text-base";

/** The money summary for each program, used on the department page too. */
export function ProgramCards({ data, compact = false }: { data: AwardsData; compact?: boolean }) {
  return (
    <div className={`grid gap-4 ${compact ? "" : "lg:grid-cols-2"}`}>
      {PROGRAMS.map((p) => {
        const s = data.programs.find((x) => x.key === p.key)!;
        const t = programTotals(data.awards, p.key, data.year, s.allocation_cents, s.cap_cents);
        const used = pct(t.awarded, s.allocation_cents);
        const likely = pct(t.likely, s.allocation_cents);
        return (
          <section key={p.key} aria-label={p.label} className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xl font-semibold text-drexel-navy">{p.label}</h3>
              <p className="text-sm text-slate-600">{s.cap_cents ? `Up to ${money(s.cap_cents, true)} a student` : "No cap set"}</p>
            </div>
            <p className="mt-2 text-[1.7rem] font-semibold tabular-nums text-drexel-navy">{money(t.left, true)} <span className="text-base font-normal text-slate-600">left of {money(s.allocation_cents, true)}</span></p>
            <div className="mt-2 flex h-3 gap-[2px] overflow-hidden rounded-full bg-[#e6ebf1]" role="img" aria-label={`${used}% awarded, ${likely}% recommended and waiting on Graduate Studies`}>
              {t.awarded > 0 && <span className="h-full bg-[#1757ac]" style={{ width: `${Math.min(100, used)}%` }} />}
              {t.likely > 0 && <span className="h-full bg-[#84b9f3]" style={{ width: `${Math.min(100 - used, likely)}%` }} />}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
              <div><dt className="text-slate-600">Awarded</dt><dd className="font-semibold tabular-nums">{money(t.awarded, true)}</dd></div>
              <div><dt className="text-slate-600">Students</dt><dd className="font-semibold tabular-nums">{t.students}</dd></div>
              <div><dt className="text-slate-600">Waiting</dt><dd className="font-semibold tabular-nums">{t.pending}</dd></div>
              <div><dt className="text-slate-600">Full awards left</dt><dd className="font-semibold tabular-nums">{s.cap_cents ? t.fullAwardsLeft : "—"}</dd></div>
            </dl>
            {!compact && (
              <p className="mt-3 text-sm text-slate-600">
                {t.likely > 0 && <>Reviewers have recommended {money(t.likely)} still waiting on Graduate Studies. </>}
                {s.budget ? <>Awards count against {s.budget.name} in Finance ({s.budget.label}).</> : <>Not tied to a Finance budget yet{atLeast(data.level, "manage") ? ": use Money and caps." : "."}</>}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Funding reviews: the travel and health subsidies, the reviewer rota, and every application (no names). */
export function Awards({ me }: { me: Me }) {
  const [year, setYear] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | { kind: "award"; row?: AwardRow; program?: string } | { kind: "settings" } | { kind: "rota"; program: string }>(null);
  const [program, setProgram] = useState("");
  const [status, setStatus] = useState("");
  const d = useLoad(() => api<AwardsData>(`/awards${year ? `?year=${year}` : ""}`), year ?? "");
  if (d.error) return <Notice>{d.error}</Notice>;
  if (!d.data) return <p role="status">Loading funding reviews…</p>;
  const data = d.data;
  const record = atLeast(data.level, "record");
  const manage = data.level === "manage";
  const today = easternToday();
  const mine = data.awards.filter((a) => a.reviewer_id === me.id && a.status === "review");
  const waiting = data.awards.filter((a) => a.status === "review");
  const rows = data.awards.filter((a) => (!program || a.program === program) && (!status || a.status === status));
  const done = () => (setSheet(null), d.reload());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Fiscal year" className={`${selCls} font-semibold`} value={data.year} onChange={(e) => setYear(e.target.value)}>
          {data.years.map((y) => <option key={y}>{y}</option>)}
        </select>
        {record && <Button className="gap-2" onClick={() => setSheet({ kind: "award" })}><Icon name="plus" />Log an application</Button>}
        {manage && <Button variant="quiet" onClick={() => setSheet({ kind: "settings" })}>Money and caps</Button>}
        {data.awards.length > 0 && <Button variant="quiet" onClick={() => exportAwards(data)}>Download as Excel</Button>}
      </div>
      <p className="max-w-3xl text-slate-700">Graduate Studies checks eligibility in InfoReady and emails reviewers. Log each application here when that email arrives: the rota assigns a reviewer and the deadline shows on their Home page. At least one GSA review is needed by the deadline, or Graduate Studies decides without GSA. Keep student names out: the InfoReady number is enough.</p>

      {mine.length > 0 && (
        <section aria-labelledby="my-reviews" className="rounded-3xl bg-drexel-gold/25 p-5">
          <h2 id="my-reviews" className="text-xl font-semibold text-drexel-navy">{mine.length === 1 ? "A review is waiting for you" : `${mine.length} reviews are waiting for you`}</h2>
          <ul className="mt-2 space-y-1">
            {mine.map((a) => <li key={a.id}><button type="button" className="text-left text-drexel-blue hover:underline" onClick={() => setSheet({ kind: "award", row: a })}>{programOf(a.program).label}{a.infoready ? ` · InfoReady ${a.infoready}` : ""} · due {day(a.review_due)}</button></li>)}
          </ul>
          <p className="mt-2 text-sm text-slate-700">Review in InfoReady (Reviews tab), then record your scores and recommendation here so the department can see where things stand.</p>
        </section>
      )}

      <ProgramCards data={data} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <Panel title={waiting.length ? `Waiting for review (${waiting.length})` : "Waiting for review"}>
          {!waiting.length ? <p className="text-slate-700">Nothing waiting.</p> : (
            <ul className="divide-y divide-slate-200 rounded-3xl bg-white ring-1 ring-slate-200">
              {waiting.map((a) => {
                const due = dueState(a.review_due, today);
                return (
                  <li key={a.id}>
                    <button type="button" className="flex w-full flex-wrap items-center gap-3 px-5 py-3 text-left hover:bg-slate-50" onClick={() => setSheet({ kind: "award", row: a })}>
                      <span className="min-w-0 flex-1 basis-48"><strong>{programOf(a.program).label}</strong>{a.infoready && ` · InfoReady ${a.infoready}`}<br /><span className="text-sm text-slate-600">{[a.conference, a.location].filter(Boolean).join(", ") || "No details yet"}</span></span>
                      <span className="text-sm">{a.reviewer_name ?? <span className="font-semibold text-red-800">No reviewer</span>}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[0.82rem] font-semibold ${due === "late" ? "bg-red-100 text-red-900" : due === "soon" ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700"}`}>{due === "late" ? "Overdue: " : "Due "}{day(a.review_due)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel title="Reviewer rota">
          {PROGRAMS.map((p) => {
            const people = data.rota.filter((r) => r.program === p.key);
            return (
              <div key={p.key} className="mb-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-drexel-navy">{p.label}</p>
                  {manage && <Button variant="quiet" className="min-h-9 px-3 text-sm" onClick={() => setSheet({ kind: "rota", program: p.key })}>Change</Button>}
                </div>
                {people.length ? (
                  <ol className="mt-1 space-y-0.5 text-slate-800">{people.map((r) => <li key={r.id}>{r.name}<span className="text-sm text-slate-600"> · {data.awards.filter((a) => a.reviewer_id === r.id && a.status === "review").length} open</span></li>)}</ol>
                ) : <p className="text-sm text-slate-600">No one yet{p.rubric ? ": applications won't be assigned until someone is added." : "."}</p>}
              </div>
            );
          })}
          <p className="text-sm text-slate-600">Each new application goes to whoever on the rota has the fewest open reviews. Reviewers also need reviewer access in InfoReady from Graduate Studies.</p>
        </Panel>
      </div>

      <Panel title="Every application">
        <div className="mb-3 flex flex-wrap gap-2">
          <select aria-label="Program" className={selCls} value={program} onChange={(e) => setProgram(e.target.value)}><option value="">Both programs</option>{PROGRAMS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select>
          <select aria-label="Status" className={selCls} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Every status</option>{AWARD_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
        </div>
        {!rows.length ? <p className="text-slate-700">No applications logged for {data.year}.</p> : (
          <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
            <table className="w-full min-w-[52rem] border-collapse">
              <thead><tr>{["Received", "Application", "Student", "Reviewer", "Score", "Status", "Amount"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((a) => {
                  const total = scoreTotal(a.scores ? (JSON.parse(a.scores) as Scores) : null);
                  return (
                    <tr key={a.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setSheet({ kind: "award", row: a })}>
                      <td className={`${td} whitespace-nowrap`}>{day(a.received_on)}</td>
                      <td className={td}><strong>{programOf(a.program).label}</strong>{a.infoready && <><br /><span className="text-sm text-slate-600">InfoReady {a.infoready}</span></>}</td>
                      <td className={td}>{[a.level, a.college].filter(Boolean).join(", ") || "—"}{a.conference && <><br /><span className="text-sm text-slate-600">{a.conference}{a.location ? `, ${a.location}` : ""}</span></>}</td>
                      <td className={td}>{a.reviewer_name ?? "—"}</td>
                      <td className={`${td} tabular-nums`}>{total != null ? `${total}/${RUBRIC_MAX}` : "—"}{a.recommendation && <><br /><span className="text-sm text-slate-600">{a.recommendation === "approve" ? `Approve ${money(a.recommended_cents, true)}` : "Deny"}</span></>}</td>
                      <td className={td}><span className={`rounded-full px-2.5 py-0.5 text-[0.82rem] font-semibold ${statusLook[a.status]}`}>{statusLabel(a.status)}</span></td>
                      <td className={`${td} tabular-nums`}>{a.amount_cents != null ? money(a.amount_cents) : a.requested_cents != null ? <span className="text-slate-600">asked {money(a.requested_cents, true)}</span> : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <ByCollege data={data} />
      </Panel>

      {sheet?.kind === "award" && <AwardSheet data={data} me={me} row={sheet.row} onClose={() => setSheet(null)} onSaved={done} />}
      {sheet?.kind === "settings" && <SettingsSheet data={data} onClose={() => setSheet(null)} onSaved={done} />}
      {sheet?.kind === "rota" && <RotaSheet data={data} program={sheet.program} onClose={() => setSheet(null)} onSaved={done} />}
    </div>
  );
}

/** Who was funded, by college and level: the numbers behind the year-end infographic. */
function ByCollege({ data }: { data: AwardsData }) {
  const awarded = data.awards.filter((a) => a.status === "awarded");
  if (!awarded.length) return null;
  const groups = new Map<string, { n: number; cents: number; masters: number; doctoral: number }>();
  for (const a of awarded) {
    const k = a.college ?? "College not recorded";
    const g = groups.get(k) ?? { n: 0, cents: 0, masters: 0, doctoral: 0 };
    g.n++;
    g.cents += a.amount_cents ?? 0;
    if (a.level === "Master's") g.masters++;
    if (a.level === "Doctoral") g.doctoral++;
    groups.set(k, g);
  }
  return (
    <details className="mt-4">
      <summary className="cursor-pointer font-semibold text-drexel-blue">Awards by college (for the year-end infographic)</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <thead><tr className="border-b border-slate-300">{["College", "Students", "Master's", "Doctoral", "Awarded"].map((h) => <th key={h} className="py-1.5 pr-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{[...groups].sort((a, b) => b[1].cents - a[1].cents).map(([k, g]) => <tr key={k} className="border-b border-slate-200"><td className="py-1.5 pr-3">{k}</td><td className="py-1.5 pr-3 tabular-nums">{g.n}</td><td className="py-1.5 pr-3 tabular-nums">{g.masters}</td><td className="py-1.5 pr-3 tabular-nums">{g.doctoral}</td><td className="py-1.5 pr-3 tabular-nums">{money(g.cents)}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

function AwardSheet({ data, me, row, onClose, onSaved }: { data: AwardsData; me: Me; row?: AwardRow; onClose: () => void; onSaved: () => void }) {
  const record = atLeast(data.level, "record");
  const reviewer = !!row && row.reviewer_id === me.id;
  const canReview = record || reviewer;
  const [f, setF] = useState({
    program: row?.program ?? "travel",
    infoready: row?.infoready ?? "",
    received_on: row?.received_on ?? easternToday(),
    review_due: row?.review_due ?? "",
    reviewer_id: row?.reviewer_id ?? 0,
    requested: dollars(row?.requested_cents),
    college: row?.college ?? "",
    level: row?.level ?? "",
    conference: row?.conference ?? "",
    location: row?.location ?? "",
    travel_start: row?.travel_start ?? "",
    travel_end: row?.travel_end ?? "",
    notes: row?.notes ?? "",
    recommendation: row?.recommendation ?? "",
    recommended: dollars(row?.recommended_cents),
    review_note: row?.review_note ?? "",
    status: (row?.status ?? "review") as AwardStatus,
    amount: dollars(row?.amount_cents),
    decided_on: row?.decided_on ?? "",
  });
  const [scores, setScores] = useState<Scores>(row?.scores ? (JSON.parse(row.scores) as Scores) : {});
  const [note, setNote] = useState<string | null>(null);
  const act = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const p = programOf(f.program);
  const cap = data.programs.find((x) => x.key === f.program)?.cap_cents ?? 0;
  const total = scoreTotal(scores);

  const save = () =>
    act.run(async () => {
      const review = { scores, recommendation: f.recommendation || null, recommended: f.recommended || null, review_note: f.review_note || null };
      const details = { infoready: f.infoready || null, received_on: f.received_on || null, review_due: f.review_due || null, requested: f.requested || null, college: f.college || null, level: f.level || null, conference: f.conference || null, location: f.location || null, travel_start: f.travel_start || null, travel_end: f.travel_end || null, notes: f.notes || null };
      if (!row) return api<{ award: AwardRow }>("/awards", { method: "POST", body: { program: f.program, ...details, ...(f.reviewer_id ? { reviewer_id: Number(f.reviewer_id) } : {}) } });
      const body: Record<string, unknown> = p.rubric || f.recommendation ? { ...review } : {};
      if (record) Object.assign(body, details, { reviewer_id: Number(f.reviewer_id) || null, status: f.status, amount: f.amount || null, decided_on: f.decided_on || null });
      if (!p.rubric && !record) Object.assign(body, review);
      const r = await api<{ award: AwardRow; note: string | null }>(`/awards/${row.id}`, { method: "PATCH", body });
      if (r.note) setNote(r.note);
      return r;
    }, (r) => { if (!(r && "note" in r && r.note)) onSaved(); });

  return (
    <Sheet label={row ? "Application" : "Log an application"} onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">{row ? `${p.label}${row.infoready ? ` · InfoReady ${row.infoready}` : ""}` : "Log an application from InfoReady"}</h2>
        <p className="text-sm text-slate-600">{p.full}. {p.about} <a className="font-semibold text-drexel-blue underline" href={p.url} target="_blank" rel="noreferrer">The program&apos;s page</a></p>
        <p className="rounded-2xl bg-[#e6eef7] px-4 py-3 text-[0.95rem] text-drexel-navy">No student names or emails here: the InfoReady number links back to the application.</p>

        <fieldset disabled={!record} className="space-y-5">
          <legend className="sr-only">Application</legend>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Program"><select className={inputCls} value={f.program} onChange={set("program")} disabled={!!row}>{PROGRAMS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></Field>
            <Field label="InfoReady number"><input className={inputCls} value={f.infoready} onChange={set("infoready")} maxLength={40} /></Field>
            <Field label="Received"><input type="date" className={inputCls} value={f.received_on} onChange={set("received_on")} /></Field>
            <Field label="Review due (InfoReady deadline)"><input type="date" className={inputCls} value={f.review_due} onChange={set("review_due")} placeholder="A week after it arrived" /></Field>
            <Field label="Reviewer">
              <select className={inputCls} value={f.reviewer_id} onChange={(e) => setF({ ...f, reviewer_id: Number(e.target.value) })}>
                <option value={0}>{row ? "No one" : "Next on the rota"}</option>
                {data.members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.department ? ` (${m.department})` : ""}</option>)}
                {row?.reviewer_id && !data.members.some((m) => m.id === row.reviewer_id) && <option value={row.reviewer_id}>{row.reviewer_name}</option>}
              </select>
            </Field>
            <Field label="Amount asked for ($)"><input className={inputCls} inputMode="decimal" value={f.requested} onChange={set("requested")} /></Field>
            <Field label="Degree level"><select className={inputCls} value={f.level} onChange={set("level")}><option value="">—</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></Field>
            <Field label="College or school" className="sm:col-span-2"><input className={inputCls} list="colleges" value={f.college} onChange={set("college")} maxLength={120} /><datalist id="colleges">{COLLEGES.map((c) => <option key={c} value={c} />)}</datalist></Field>
          </div>
          {p.key === "travel" && (
            <div className="grid gap-5 sm:grid-cols-4">
              <Field label="Conference" className="sm:col-span-2"><input className={inputCls} value={f.conference} onChange={set("conference")} maxLength={200} /></Field>
              <Field label="City, state" className="sm:col-span-2"><input className={inputCls} value={f.location} onChange={set("location")} maxLength={120} /></Field>
              <Field label="Travel from"><input type="date" className={inputCls} value={f.travel_start} onChange={set("travel_start")} /></Field>
              <Field label="Travel to"><input type="date" className={inputCls} value={f.travel_end} onChange={set("travel_end")} /></Field>
            </div>
          )}
          <Field label="Notes (optional, no names)"><input className={inputCls} value={f.notes} onChange={set("notes")} maxLength={1000} /></Field>
        </fieldset>

        {row && (
          <fieldset disabled={!canReview} className="space-y-4 rounded-3xl bg-[#f2f5f9] p-5">
            <legend className="sr-only">Review</legend>
            <p className="font-semibold text-drexel-navy">Review{row.reviewer_name ? ` by ${row.reviewer_name}` : ""}{reviewer ? " (you)" : ""}</p>
            {p.rubric && (
              <div className="grid gap-3 sm:grid-cols-2">
                {RUBRIC.map((r) => (
                  <label key={r.key} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-2">
                    <span className="text-sm">{r.label}</span>
                    <select className="min-h-10 rounded-lg border border-slate-300 px-2" value={scores[r.key] ?? ""} onChange={(e) => setScores({ ...scores, [r.key]: e.target.value ? Number(e.target.value) : undefined })}>
                      <option value="">—</option>
                      {Array.from({ length: r.max }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                    </select>
                  </label>
                ))}
                <p className="self-center font-semibold text-drexel-navy">Total: {total ?? "—"} / {RUBRIC_MAX}</p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Recommendation"><select className={inputCls} value={f.recommendation} onChange={set("recommendation")}><option value="">Not yet</option><option value="approve">Approve</option><option value="deny">Deny</option></select></Field>
              <Field label={`Recommended amount ($${cap ? `, up to ${cap / 100}` : ""})`}><input className={inputCls} inputMode="decimal" value={f.recommended} onChange={set("recommended")} disabled={f.recommendation !== "approve"} /></Field>
            </div>
            <Field label="Justification (as entered in InfoReady; no names)"><textarea className={`${inputCls} min-h-16`} value={f.review_note} onChange={set("review_note")} maxLength={1000} /></Field>
          </fieldset>
        )}

        {row && record && (
          <fieldset className="space-y-4 rounded-3xl bg-[#f2f5f9] p-5">
            <legend className="sr-only">Outcome</legend>
            <p className="font-semibold text-drexel-navy">Outcome from Graduate Studies</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Status"><select className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as AwardStatus, amount: e.target.value === "awarded" && !f.amount ? f.recommended : f.amount })}>{AWARD_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
              <Field label="Amount awarded ($)"><input className={inputCls} inputMode="decimal" value={f.amount} onChange={set("amount")} disabled={f.status !== "awarded"} /></Field>
              <Field label="Decided on"><input type="date" className={inputCls} value={f.decided_on} onChange={set("decided_on")} /></Field>
            </div>
            <p className="text-sm text-slate-600">{data.programs.find((x) => x.key === f.program)?.budget ? "An award is added to the program's Finance budget as approved spending; Finance marks it paid." : "This program isn't tied to a Finance budget for the year, so awards don't show in Finance yet."}</p>
          </fieldset>
        )}

        {note && <Notice>{note}</Notice>}
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          {(record || reviewer) && <Button disabled={act.busy} onClick={save}>{act.busy ? "Saving…" : row ? "Save" : "Log it"}</Button>}
          <Button variant="quiet" onClick={note ? onSaved : onClose}>Close</Button>
          {row && data.level === "manage" && <Button variant="danger" disabled={act.busy} onClick={() => confirm("Delete this application from the portal? (It stays in InfoReady.)") && void act.run(() => api(`/awards/${row.id}`, { method: "DELETE" }), onSaved)}>Delete</Button>}
        </div>
      </div>
    </Sheet>
  );
}

function SettingsSheet({ data, onClose, onSaved }: { data: AwardsData; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(Object.fromEntries(data.programs.map((p) => [p.key, { allocation: dollars(p.allocation_cents), cap: dollars(p.cap_cents), budget_id: p.budget_id ?? 0 }])));
  const act = useAction();
  return (
    <Sheet label="Money and caps" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">Money and caps for {data.year}</h2>
        {PROGRAMS.map((p) => (
          <fieldset key={p.key} className="space-y-3 rounded-3xl bg-[#f2f5f9] p-5">
            <legend className="font-semibold text-drexel-navy">{p.label}</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Allocated ($)"><input className={inputCls} inputMode="decimal" value={f[p.key].allocation} onChange={(e) => setF({ ...f, [p.key]: { ...f[p.key], allocation: e.target.value } })} /></Field>
              <Field label="Most per student ($)"><input className={inputCls} inputMode="decimal" value={f[p.key].cap} onChange={(e) => setF({ ...f, [p.key]: { ...f[p.key], cap: e.target.value } })} /></Field>
              <Field label="Finance budget">
                <select className={inputCls} value={f[p.key].budget_id} onChange={(e) => setF({ ...f, [p.key]: { ...f[p.key], budget_id: Number(e.target.value) } })}>
                  <option value={0}>{data.budgets.length ? "Not tied to one" : `No ${data.year} budgets in Finance yet`}</option>
                  {data.budgets.map((b) => <option key={b.id} value={b.id}>{b.name} ({money(b.allocated_cents, true)})</option>)}
                </select>
              </Field>
            </div>
          </fieldset>
        ))}
        <p className="text-sm text-slate-600">Tie each program to its fund in Finance once Finance has set up {data.year}: awards then appear there as approved spending.</p>
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy} onClick={() => act.run(async () => { for (const p of PROGRAMS) await api("/awards/settings", { method: "PUT", body: { program: p.key, year: data.year, allocation: f[p.key].allocation || "0", cap: f[p.key].cap || "0", budget_id: f[p.key].budget_id || null } }); }, onSaved)}>Save</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Sheet>
  );
}

function RotaSheet({ data, program, onClose, onSaved }: { data: AwardsData; program: string; onClose: () => void; onSaved: () => void }) {
  const [ids, setIds] = useState(data.rota.filter((r) => r.program === program).map((r) => r.id));
  const [q, setQ] = useState("");
  const act = useAction();
  const name = (id: number) => data.members.find((m) => m.id === id)?.name ?? data.rota.find((r) => r.id === id)?.name ?? "Someone";
  const move = (i: number, by: number) => { const n = [...ids]; [n[i], n[i + by]] = [n[i + by], n[i]]; setIds(n); };
  const others = data.members.filter((m) => !ids.includes(m.id) && (!q || `${m.name} ${m.department ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Sheet label="Reviewer rota" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">{programOf(program).label}: reviewers</h2>
        <p className="text-slate-700">New applications go to whoever here has the fewest open reviews; ties go to whoever was given one longest ago, then the order below.</p>
        <ol className="space-y-2">
          {ids.map((id, i) => (
            <li key={id} className="flex items-center gap-2 rounded-2xl bg-[#f2f5f9] px-4 py-2">
              <span className="flex-1 font-semibold">{i + 1}. {name(id)}</span>
              <Button variant="quiet" className="min-h-9 px-3" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${name(id)} up`}>↑</Button>
              <Button variant="quiet" className="min-h-9 px-3" disabled={i === ids.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${name(id)} down`}>↓</Button>
              <Button variant="quiet" className="min-h-9 px-3" onClick={() => setIds(ids.filter((x) => x !== id))}>Remove</Button>
            </li>
          ))}
          {!ids.length && <li className="text-slate-600">No one yet.</li>}
        </ol>
        <Field label="Add a board member"><input type="search" className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person" /></Field>
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {others.slice(0, 30).map((m) => <li key={m.id}><button type="button" className="w-full rounded-xl px-3 py-2 text-left hover:bg-slate-100" onClick={() => setIds([...ids, m.id])}>+ {m.name}<span className="text-sm text-slate-600">{m.department ? ` · ${m.department}` : ""}</span></button></li>)}
        </ul>
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy} onClick={() => act.run(() => api("/awards/rota", { method: "PUT", body: { program, member_ids: ids } }), onSaved)}>Save the rota</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Sheet>
  );
}

function exportAwards(data: AwardsData) {
  const m = (c: number | null | undefined) => (c == null ? "" : (c / 100).toFixed(2));
  const rows = data.awards.map((a) => [programOf(a.program).label, a.infoready ?? "", a.received_on, a.review_due ?? "", a.reviewer_name ?? "", statusLabel(a.status), a.level ?? "", a.college ?? "", a.conference ?? "", a.location ?? "", a.travel_start ?? "", a.travel_end ?? "", m(a.requested_cents), String(scoreTotal(a.scores ? (JSON.parse(a.scores) as Scores) : null) ?? ""), a.recommendation ?? "", m(a.recommended_cents), m(a.amount_cents), a.decided_on ?? ""]);
  const summary = PROGRAMS.map((p) => {
    const s = data.programs.find((x) => x.key === p.key)!;
    const t = programTotals(data.awards, p.key, data.year, s.allocation_cents, s.cap_cents);
    return [p.label, m(s.allocation_cents), m(s.cap_cents), m(t.awarded), String(t.students), m(t.average), m(t.left), String(t.denied)];
  });
  const blob = new Blob([book([
    { name: "Summary", header: ["Program", "Allocated", "Cap", "Awarded", "Students", "Average award", "Left", "Denied"], rows: summary, widths: [28, 12, 10, 12, 10, 14, 12, 8] },
    { name: "Applications", header: ["Program", "InfoReady", "Received", "Review due", "Reviewer", "Status", "Level", "College", "Conference", "Location", "From", "To", "Asked", "Score", "Recommendation", "Recommended", "Awarded", "Decided"], rows, widths: [24, 11, 11, 11, 20, 12, 10, 34, 30, 18, 11, 11, 10, 7, 14, 12, 10, 11] },
  ]) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `GSA funding reviews ${data.year}.xlsx` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
