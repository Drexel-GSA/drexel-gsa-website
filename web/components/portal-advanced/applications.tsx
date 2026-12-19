"use client";

import { useState } from "react";
import { api, type Me } from "./api";
import {
  APP_STATUSES,
  DECIDED,
  INTERVIEW_QUESTIONS,
  interviewInvite,
  MANUAL_STATUSES,
  QUESTIONS,
  readScores,
  RETENTION_DAYS,
  ROLE_INTERESTS,
  RUBRIC,
  rubricDone,
  rubricTotal,
  SCORE_LABELS,
  statusLabel,
  strongBasis,
  type AppStatus,
  type Scores,
} from "./apply-rules";
import { Icon } from "./icons";
import { toClipboard } from "./invite";
import { Button, Field, inputCls, Notice, Sheet, useAction, useLoad } from "./ui";
import { OpenMotionSheet } from "./votes";

export type Application = {
  id: number;
  name: string;
  email: string;
  program: string | null;
  department: string | null;
  second_choice: string | null;
  role_interest: string | null;
  answers: string | null;
  eligible_confirmed: number;
  resume_name: string | null;
  status: AppStatus;
  interview_at: string | null;
  interviewers: string | null;
  scores: string | null;
  notes: string | null;
  motion_id: number | null;
  member_id: number | null;
  decided_at: string | null;
  purged_at: string | null;
  created_at: string;
};

const look: Record<string, string> = {
  new: "bg-amber-100 text-amber-900",
  invited: "bg-sky-100 text-sky-900",
  interviewed: "bg-indigo-100 text-indigo-900",
  nominated: "bg-drexel-gold/40 text-drexel-navy",
  accepted: "bg-emerald-100 text-emerald-900",
  declined: "bg-slate-200 text-slate-700",
  withdrawn: "bg-slate-100 text-slate-600",
};
const day = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));
const parse = <T,>(s: string | null, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};
const roleLabel = (k: string | null) => ROLE_INTERESTS.find((r) => r.key === k)?.label ?? k ?? "";

export function Applications({ me }: { me: Me }) {
  const list = useLoad(() => api<{ applications: Application[]; resumes: boolean }>("/applications"));
  const [view, setView] = useState<"active" | "decided">("active");
  const [openId, setOpenId] = useState<number | null>(null);
  const apps = list.data?.applications ?? [];
  const active = apps.filter((a) => !DECIDED.includes(a.status));
  const shown = view === "active" ? active : apps.filter((a) => DECIDED.includes(a.status));
  const current = apps.find((a) => a.id === openId) ?? null;
  const counts = APP_STATUSES.map((s) => ({ ...s, n: apps.filter((a) => a.status === s.key).length })).filter((s) => s.n && !DECIDED.includes(s.key));

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-lg text-slate-700">
        Applications from the apply page on the GSA website. Invite people to interview, score the interview with the standard rubric, then propose the appointment: the board votes, and if it passes the person is added to the team automatically.
        {" "}Answers, notes, scores and resumes are deleted {RETENTION_DAYS} days after a decision.
      </p>
      {list.error && <Notice>{list.error}</Notice>}
      {list.data && (
        <>
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Which applications">
            {(["active", "decided"] as const).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`min-h-11 rounded-full px-4 font-semibold ${view === v ? "bg-drexel-navy text-white" : "bg-[#e6eef7] text-drexel-navy"}`}>
                {v === "active" ? `In progress (${active.length})` : `Decided (${apps.length - active.length})`}
              </button>
            ))}
            {view === "active" && counts.length > 0 && <p className="ml-2 text-sm text-slate-600">{counts.map((c) => `${c.n} ${c.label.toLowerCase()}`).join(" · ")}</p>}
          </div>
          {!shown.length && <p className="text-slate-700">{view === "active" ? "No applications waiting. The apply page is /apply/ on the GSA website." : "Nothing decided yet."}</p>}
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((a) => {
              const s = readScores(parse(a.scores, {}));
              const answers = parse<Record<string, string>>(a.answers, {});
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => setOpenId(a.id)} className="flex h-full w-full flex-col items-start rounded-3xl bg-[#f2f5f9] p-5 text-left transition-colors hover:bg-[#e6eef7]">
                    <span className={`rounded-full px-2.5 py-0.5 text-[0.82rem] font-semibold ${look[a.status]}`}>{statusLabel(a.status)}</span>
                    <span className="mt-3 text-xl font-semibold text-drexel-navy">{a.name}</span>
                    <span className="text-slate-700">{[a.department, a.second_choice && `then ${a.second_choice}`].filter(Boolean).join(", ")}</span>
                    <span className="mt-2 text-sm text-slate-600">{[roleLabel(a.role_interest).split(" (")[0], answers.hours].filter(Boolean).join(" · ")}</span>
                    <span className="mt-auto pt-3 text-sm text-slate-600">
                      Applied {day(a.created_at)}
                      {rubricDone(s) && <> · Scored {rubricTotal(s)}/18</>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {current && <Detail key={current.id} a={current} me={me} resumes={Boolean(list.data?.resumes)} onClose={() => setOpenId(null)} onChange={list.reload} />}
    </div>
  );
}

function Detail({ a, me, resumes, onClose, onChange }: { a: Application; me: Me; resumes: boolean; onClose: () => void; onChange: () => void }) {
  const act = useAction();
  const answers = parse<Record<string, string>>(a.answers, {});
  const [scores, setScores] = useState<Scores>(() => readScores(parse(a.scores, {})));
  const [notes, setNotes] = useState(a.notes ?? "");
  const [when, setWhen] = useState(a.interview_at ?? "");
  const [who, setWho] = useState(a.interviewers ?? "");
  const [where, setWhere] = useState("");
  const [copied, setCopied] = useState("");
  const [proposing, setProposing] = useState(false);
  const dirty = JSON.stringify(scores) !== JSON.stringify(readScores(parse(a.scores, {}))) || notes !== (a.notes ?? "") || when !== (a.interview_at ?? "") || who !== (a.interviewers ?? "");
  const invite = interviewInvite(a, { when, where, from: `${me.name}${me.title ? `\n${me.title}` : ""}\nGraduate Student Association, Drexel University` });
  const basis = strongBasis(scores);
  const locked = Boolean(a.purged_at);

  const patch = (body: Record<string, unknown>) => act.run(() => api(`/applications/${a.id}`, { method: "PATCH", body }), onChange);
  const saveInterview = () => patch({ scores, notes, interview_at: when, interviewers: who, ...(a.status === "invited" || a.status === "new" ? (rubricDone(scores) ? { status: "interviewed" } : {}) : {}) });
  const copy = (label: string, text: string) => void toClipboard(text).then((ok) => ok && setCopied(label));

  return (
    <Sheet label={`Application from ${a.name}`} onClose={onClose} guard={() => !act.busy && (!dirty || confirm("Close without saving the interview notes?"))}>
      <div className="space-y-7 p-6 sm:p-8">
        <header>
          <span className={`rounded-full px-2.5 py-0.5 text-[0.82rem] font-semibold ${look[a.status]}`}>{statusLabel(a.status)}</span>
          <h2 className="mt-3 text-[1.9rem] font-semibold text-drexel-navy">{a.name}</h2>
          <p className="text-slate-700">
            <a className="font-semibold text-drexel-blue underline underline-offset-2" href={`mailto:${a.email}`}>{a.email}</a>
            {a.program && <> · {a.program}</>} · Applied {day(a.created_at)}
          </p>
        </header>

        {locked ? (
          <Notice kind="ok">The answers, notes, scores and resume were deleted {RETENTION_DAYS} days after the decision, as the apply page promises.</Notice>
        ) : (
          <section aria-label="Their answers" className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div><dt className="text-sm font-semibold text-slate-600">Department</dt><dd>{a.department}{a.second_choice && `, then ${a.second_choice}`}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-600">Interested in</dt><dd>{roleLabel(a.role_interest)}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-600">Time</dt><dd>{answers.hours ?? "—"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-600">Executive Board seat</dt><dd>{a.eligible_confirmed ? "Confirmed in-person classes and a 3.0 GPA or higher" : "Didn't confirm (fine for a chair or committee seat)"}</dd></div>
            </dl>
            {QUESTIONS.map((q) => (
              <div key={q.key}>
                <p className="text-sm font-semibold text-slate-600">{q.label}</p>
                <p className="mt-1 whitespace-pre-line text-slate-900">{answers[q.key] || "—"}</p>
              </div>
            ))}
            {a.resume_name && resumes && (
              <a href={`/api/portal/advanced/applications/${a.id}/resume`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#e6eef7] px-4 font-semibold text-drexel-navy hover:bg-[#d3e1f0]"><Icon name="receipt" />Download the resume</a>
            )}
          </section>
        )}

        {!locked && !DECIDED.includes(a.status) && (
          <>
            <section aria-labelledby="invite-h" className="space-y-4 rounded-3xl bg-[#f2f5f9] p-5">
              <h3 id="invite-h" className="text-xl font-semibold text-drexel-navy">1. Invite them to interview</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="When"><input className={inputCls} value={when} onChange={(e) => setWhen(e.target.value)} maxLength={40} placeholder="Thu Jan 14, 5:30 pm" /></Field>
                <Field label="Where"><input className={inputCls} value={where} onChange={(e) => setWhere(e.target.value)} maxLength={120} placeholder="Zoom link or a room" /></Field>
              </div>
              <pre className="max-h-60 overflow-y-auto rounded-2xl bg-white p-4 font-[inherit] text-sm whitespace-pre-wrap text-slate-800">{invite.body}</pre>
              <div className="flex flex-wrap gap-2">
                <Button variant="quiet" onClick={() => copy("subject", invite.subject)}>{copied === "subject" ? "Copied" : "Copy the subject"}</Button>
                <Button variant="quiet" onClick={() => copy("body", invite.body)}>{copied === "body" ? "Copied" : "Copy the email"}</Button>
                <a className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#e6eef7] px-5 font-semibold text-drexel-navy hover:bg-[#d3e1f0]" href={`mailto:${a.email}?subject=${encodeURIComponent(invite.subject)}&body=${encodeURIComponent(invite.body)}`}>Open in email<Icon name="out" className="size-4" /></a>
                {a.status === "new" && <Button disabled={act.busy} onClick={() => void patch({ status: "invited", interview_at: when || undefined })}>Mark as invited</Button>}
              </div>
              <p className="text-sm text-slate-600">Send it from the GSA account so replies reach the whole team.</p>
            </section>

            <section aria-labelledby="score-h" className="space-y-4 rounded-3xl bg-[#f2f5f9] p-5">
              <h3 id="score-h" className="text-xl font-semibold text-drexel-navy">2. Interview and score</h3>
              <details className="rounded-2xl bg-white p-4">
                <summary className="cursor-pointer font-semibold text-drexel-navy">The five standard questions</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-800">{INTERVIEW_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol>
              </details>
              <Field label="Interviewers"><input className={inputCls} value={who} onChange={(e) => setWho(e.target.value)} maxLength={300} placeholder="Who sat on the panel" /></Field>
              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-drexel-navy">Score each area: 1 concern, 2 meets, 3 strong</legend>
                {RUBRIC.map((r) => (
                  <div key={r.key} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{r.label}{r.critical && <span className="ml-2 text-sm font-normal text-slate-600">a 1 here rules out a strong basis</span>}</p>
                      <p className="text-sm text-slate-600">{r.hint}</p>
                    </div>
                    <div className="flex gap-1.5" role="radiogroup" aria-label={r.label}>
                      {([1, 2, 3] as const).map((n) => (
                        <button key={n} type="button" role="radio" aria-checked={scores[r.key] === n} title={SCORE_LABELS[n]} onClick={() => setScores({ ...scores, [r.key]: n })}
                          className={`grid size-11 place-items-center rounded-full font-semibold ${scores[r.key] === n ? (n === 1 ? "bg-red-700 text-white" : "bg-drexel-navy text-white") : "bg-[#e6eef7] text-drexel-navy hover:bg-[#d3e1f0]"}`}>{n}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </fieldset>
              <p className={`font-semibold ${basis === true ? "text-emerald-900" : basis === false ? "text-amber-900" : "text-slate-600"}`} role="status">
                {basis === null ? `Scored ${rubricTotal(scores)} so far; finish all six areas.` : basis ? `${rubricTotal(scores)}/18: a strong basis for a nomination.` : `${rubricTotal(scores)}/18: not a strong basis (it needs 12 or more, with no 1 in reliability or time commitment).`}
              </p>
              <Field label="Notes"><textarea className={`${inputCls} min-h-28`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} placeholder="Short notes, the same for every candidate" /></Field>
              <Button disabled={act.busy || !dirty} onClick={() => void saveInterview()}>{act.busy ? "Saving…" : "Save the interview"}</Button>
            </section>

            <section aria-labelledby="decide-h" className="space-y-3 rounded-3xl bg-[#f2f5f9] p-5">
              <h3 id="decide-h" className="text-xl font-semibold text-drexel-navy">3. Decide</h3>
              {a.status === "nominated" ? (
                <p className="text-slate-800">The board is voting on this appointment. See Votes.</p>
              ) : (
                <>
                  <p className="text-slate-700">The President nominates and the board votes (§4.4). If the vote passes, {a.name.split(" ")[0]} is added to the team and can sign in.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={act.busy || dirty} onClick={() => setProposing(true)}>Propose the appointment</Button>
                    <Button variant="quiet" disabled={act.busy} onClick={() => confirm(`Mark ${a.name}'s application as not this time? Their details are deleted after ${RETENTION_DAYS} days.`) && void patch({ status: "declined" })}>Not this time</Button>
                    <Button variant="quiet" disabled={act.busy} onClick={() => void patch({ status: "withdrawn" })}>They withdrew</Button>
                  </div>
                  {dirty && <p className="text-sm text-slate-600">Save the interview first.</p>}
                </>
              )}
            </section>
          </>
        )}
        {DECIDED.includes(a.status) && a.status !== "accepted" && !locked && (
          <div className="flex flex-wrap gap-2">
            <Button variant="quiet" disabled={act.busy} onClick={() => void patch({ status: "interviewed" })}>Reopen</Button>
          </div>
        )}
        <details className="text-sm text-slate-600">
          <summary className="cursor-pointer">Set the stage by hand</summary>
          <select className={`${inputCls} w-auto`} value={a.status} disabled={act.busy || a.status === "nominated" || a.status === "accepted"} onChange={(e) => void patch({ status: e.target.value })}>
            {APP_STATUSES.filter((s) => MANUAL_STATUSES.includes(s.key) || s.key === a.status).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </details>
        {act.error && <Notice>{act.error}</Notice>}
      </div>
      {proposing && <OpenMotionSheet application={{ id: a.id, name: a.name, department: a.department === "Not sure yet" ? null : a.department }} onClose={() => setProposing(false)} onOpened={() => (setProposing(false), onChange())} />}
    </Sheet>
  );
}
