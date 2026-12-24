"use client";

import { useMemo, useState } from "react";
import { api, type Me, type Member } from "./api";
import { Icon } from "./icons";
import { toClipboard } from "./invite";
import type { LibraryDoc } from "./library";
import { docHash, type DocSectionOut } from "./library-rules";
import { Button, Field, inputCls, Notice, Sheet, useAction, useLoad } from "./ui";
import { CHOICES, defaultClose, kindOf, MOTION_KINDS, RULES, secretByDefault, timeLeft, type Choice, type MotionKind, type Rule } from "./vote-rules";

export type Motion = {
  id: number;
  kind: MotionKind;
  title: string;
  details: string | null;
  refs: string | null;
  rule: Rule;
  secret: boolean;
  status: "open" | "closed" | "withdrawn";
  closes_at: string;
  closed_at: string | null;
  created_by: string;
  created_at: string;
  eligible: number;
  cast: number;
  result: "passed" | "failed" | "tie" | null;
  result_reason: string | null;
  tiebreak: "passed" | "failed" | null;
  tally: { yes: number; no: number; abstain: number } | null;
  appoint: { name: string; department: string | null; title: string | null } | null;
  subject: string | null;
  my: { can_vote: boolean; voted: boolean; choice: Choice | null; no_vote: "shared" | "subject" | "advisor" | "late" | null };
  minutes: string | null;
  ballots?: { name: string; voted: boolean; choice: Choice | null }[];
};

/** Votes still waiting for this person: shown on Home. */
export const waitingFor = (motions: Motion[]) => motions.filter((m) => m.status === "open" && m.my.can_vote && (!m.my.voted || (!m.secret && !m.my.choice)));

const when = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const ruleLabel = (r: Rule) => RULES.find((x) => x.key === r)!.label;

function Refs({ refs }: { refs: string | null }) {
  const list = (refs ?? "").split(",").map((r) => r.trim()).filter(Boolean);
  if (!list.length) return null;
  return (
    <p className="flex flex-wrap gap-2">
      {list.map((r) => {
        const [slug, anchor] = r.split("/");
        return (
          <a key={r} href={docHash(slug, anchor)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-drexel-blue hover:underline">
            <Icon name="library" className="size-4" />{/^\d/.test(anchor) ? `§${anchor}` : anchor.replace(/-/g, " ")}
          </a>
        );
      })}
    </p>
  );
}

const resultLook: Record<string, string> = { passed: "bg-emerald-100 text-emerald-900", failed: "bg-slate-200 text-slate-800", tie: "bg-amber-100 text-amber-900", withdrawn: "bg-slate-100 text-slate-600" };
function resultOf(m: Motion) {
  if (m.status === "withdrawn") return "withdrawn";
  if (m.result === "tie" && m.tiebreak) return m.tiebreak;
  return m.result ?? "open";
}

export function Votes({ me }: { me: Me }) {
  const admin = me.role === "admin";
  const list = useLoad(() => api<{ motions: Motion[] }>("/motions"));
  const [opening, setOpening] = useState(false);
  const motions = list.data?.motions ?? [];
  const open = motions.filter((m) => m.status === "open");
  const closed = motions.filter((m) => m.status !== "open");

  return (
    <div className="space-y-8">
      <p className="max-w-3xl text-lg text-slate-700">
        Every voting board member can vote here (advisors and volunteers don’t vote). Results are recorded for the minutes; personnel motions stay disabled.
        A motion closes at its deadline, or as soon as everyone has voted.
      </p>
      {admin && <Button className="gap-2" onClick={() => setOpening(true)}><Icon name="plus" />Open a motion</Button>}
      {list.error && <Notice>{list.error}</Notice>}
      {!list.data && !list.error && <p role="status">Loading votes…</p>}
      {list.data && (
        <>
          <section aria-labelledby="open-votes" className="space-y-4">
            <h2 id="open-votes" className="text-[1.6rem] font-semibold text-drexel-navy">Open {open.length ? `(${open.length})` : ""}</h2>
            {!open.length && <p className="text-slate-700">Nothing to vote on right now.</p>}
            {open.map((m) => <OpenMotion key={m.id} m={m} admin={admin} onChange={list.reload} />)}
          </section>
          {closed.length > 0 && (
            <section aria-labelledby="closed-votes" className="space-y-4">
              <h2 id="closed-votes" className="text-[1.6rem] font-semibold text-drexel-navy">Decided</h2>
              {closed.map((m) => <ClosedMotion key={m.id} m={m} admin={admin} onChange={list.reload} />)}
            </section>
          )}
        </>
      )}
      {opening && <OpenSheet onClose={() => setOpening(false)} onOpened={() => (setOpening(false), list.reload())} />}
    </div>
  );
}

function Header({ m }: { m: Motion }) {
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-slate-600">
        <span>{kindOf(m.kind).label}</span>
        <span aria-hidden="true">·</span>
        <span>{ruleLabel(m.rule)}</span>
        <span aria-hidden="true">·</span>
        <span>{m.secret ? "Secret ballot" : "Recorded vote"}</span>
      </p>
      <h3 className="mt-1.5 text-[1.35rem] font-semibold text-drexel-navy">{m.title}</h3>
      {m.subject && <p className="mt-1 text-slate-700">About {m.subject}, who doesn&apos;t vote on it.</p>}
      {m.details && <p className="mt-2 whitespace-pre-line text-slate-800">{m.details}</p>}
      <div className="mt-3"><Refs refs={m.refs} /></div>
    </>
  );
}

function OpenMotion({ m, admin, onChange }: { m: Motion; admin: boolean; onChange: () => void }) {
  const act = useAction();
  const [who, setWho] = useState<Motion["ballots"] | null>(null);
  const vote = (choice: Choice) => {
    if (m.secret && !confirm(`Vote ${choice} on “${m.title}”? Secret ballots can't be changed afterwards.`)) return;
    void act.run(() => api(`/motions/${m.id}/vote`, { method: "POST", body: { choice } }), onChange);
  };
  const admin_ = (action: "close" | "withdraw") => {
    const ask = action === "close" ? "Close this vote now and count it?" : "Withdraw this motion? Nobody's votes will count.";
    if (confirm(ask)) void act.run(() => api(`/motions/${m.id}`, { method: "POST", body: { action } }), onChange);
  };
  const locked = m.secret && m.my.voted;
  const pct = m.eligible ? Math.round((m.cast / m.eligible) * 100) : 0;
  return (
    <article className="rounded-3xl bg-[#f2f5f9] p-5 sm:p-7">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0">
          <Header m={m} />
          {m.my.can_vote ? (
            locked ? (
              <p className="mt-5 inline-flex items-center gap-2 font-semibold text-emerald-900"><Icon name="check" />You&apos;ve voted. Your ballot is secret.</p>
            ) : (
              <div className="mt-5" role="group" aria-label="Your vote">
                {m.my.choice && <p className="mb-2 text-sm text-slate-700">You voted <strong>{m.my.choice}</strong>. You can change it until the vote closes.</p>}
                <div className="flex flex-wrap gap-2">
                  {CHOICES.map((c) => (
                    <Button key={c.key} disabled={act.busy} variant={m.my.choice === c.key ? "primary" : "quiet"} aria-pressed={m.my.choice === c.key} onClick={() => vote(c.key)} className="min-w-24">{c.label}</Button>
                  ))}
                </div>
              </div>
            )
          ) : (
            <p className="mt-5 text-slate-700">
              {m.my.no_vote === "shared" ? "The shared GSA account doesn't vote. Sign in as yourself to vote." : m.my.no_vote === "subject" ? "This motion is about you, so you don't vote on it." : m.my.no_vote === "advisor" ? "Advisors don't vote. On a tie, the Advisory Board decides." : "You joined the board after this opened, so you don't vote on it."}
            </p>
          )}
          {act.error && <div className="mt-3"><Notice>{act.error}</Notice></div>}
        </div>
        <div className="space-y-3 rounded-2xl bg-white p-4">
          <p className="text-sm font-semibold text-slate-600">Closes {when(m.closes_at)}</p>
          <p className="text-2xl font-semibold text-drexel-navy">{timeLeft(m.closes_at)} left</p>
          <div>
            <p className="text-sm text-slate-700">{m.cast} of {m.eligible} have voted</p>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200" role="presentation"><div className="h-full rounded-full bg-drexel-blue" style={{ width: `${pct}%` }} /></div>
          </div>
          <p className="text-sm text-slate-600">{RULES.find((r) => r.key === m.rule)!.hint}</p>
          {admin && (
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
              <Button variant="quiet" disabled={act.busy} onClick={() => void act.run(() => api<{ motion: Motion }>(`/motions/${m.id}`), (r) => setWho(r.motion.ballots ?? []))}>Who hasn&apos;t voted</Button>
              <Button variant="quiet" disabled={act.busy} onClick={() => admin_("close")}>Close now</Button>
              <Button variant="danger" disabled={act.busy} onClick={() => admin_("withdraw")}>Withdraw</Button>
            </div>
          )}
          {who && (
            <p className="text-sm text-slate-700">
              {who.filter((b) => !b.voted).length ? <>Still to vote: {who.filter((b) => !b.voted).map((b) => b.name).join(", ")}.</> : "Everyone has voted."}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

function ClosedMotion({ m, admin, onChange }: { m: Motion; admin: boolean; onChange: () => void }) {
  const act = useAction();
  const [copied, setCopied] = useState(false);
  const [ballots, setBallots] = useState<Motion["ballots"] | null>(null);
  const r = resultOf(m);
  const t = m.tally;
  return (
    <article className="rounded-3xl border border-slate-200 p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1"><Header m={m} /></div>
        <span className={`rounded-full px-3 py-1 font-semibold capitalize ${resultLook[r] ?? ""}`}>{r === "tie" ? "Tied" : r}</span>
      </div>
      {t && (
        <p className="mt-4 text-slate-800">
          <strong>{t.yes}</strong> yes · <strong>{t.no}</strong> no · <strong>{t.abstain}</strong> abstain, of {m.eligible} who could vote. {m.result_reason}
          {m.tiebreak && ` The Advisory Board broke the tie: ${m.tiebreak}.`}
        </p>
      )}
      {m.status === "withdrawn" && <p className="mt-4 text-slate-700">Withdrawn before it was decided.</p>}
      {m.appoint && m.kind === "appointment" && r === "passed" && <p className="mt-2 font-semibold text-emerald-900">{m.appoint.name} received a passing result; roster changes require independent approval.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {m.minutes && (
          <Button variant="quiet" className="gap-2" onClick={() => void toClipboard(m.minutes!).then((ok) => ok && setCopied(true))}>{copied ? "Copied" : "Copy for the minutes"}</Button>
        )}
        {!m.secret && m.status === "closed" && (
          <Button variant="quiet" disabled={act.busy} onClick={() => void act.run(() => api<{ motion: Motion }>(`/motions/${m.id}`), (x) => setBallots(x.motion.ballots ?? []))}>How people voted</Button>
        )}
        {admin && m.result === "tie" && !m.tiebreak && (
          <>
            <Button disabled={act.busy} onClick={() => confirm("Record that the Advisory Board broke the tie in favour?") && void act.run(() => api(`/motions/${m.id}`, { method: "POST", body: { action: "tiebreak", decision: "passed" } }), onChange)}>Advisory Board: in favour</Button>
            <Button variant="quiet" disabled={act.busy} onClick={() => confirm("Record that the Advisory Board broke the tie against?") && void act.run(() => api(`/motions/${m.id}`, { method: "POST", body: { action: "tiebreak", decision: "failed" } }), onChange)}>Advisory Board: against</Button>
          </>
        )}
      </div>
      {ballots && (
        <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {ballots.map((b) => <li key={b.name}>{b.name}: <strong>{b.choice ?? "didn't vote"}</strong></li>)}
        </ul>
      )}
      {act.error && <div className="mt-3"><Notice>{act.error}</Notice></div>}
    </article>
  );
}

/** Today's date and time as a value for <input type="datetime-local">, in the browser's time zone. */
const localInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function OpenSheet({ onClose, onOpened, application }: { onClose: () => void; onOpened: () => void; application?: { id: number; name: string; department: string | null } }) {
  const [kind, setKind] = useState<MotionKind>(application ? "appointment" : "other");
  const [rule, setRule] = useState<Rule>(kindOf(kind).rule);
  const [secret, setSecret] = useState(secretByDefault(kind));
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [closes, setCloses] = useState(() => localInput(defaultClose()));
  const [subject, setSubject] = useState("");
  const [name, setName] = useState(application?.name ?? "");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState(application?.department ?? "");
  const [position, setPosition] = useState("");
  const act = useAction();
  const people = useLoad(() => api<{ members: Member[] }>("/members"));
  const docs = useLoad(() => api<{ docs: LibraryDoc[] }>("/library"));
  const governing = (docs.data?.docs ?? []).filter((d) => d.category === "governing" && d.sections > 1);
  const constitution = governing[0];
  // Until someone changes the sections, the kind's own section (§4.4 for an appointment) is linked by default.
  const [picked, setPicked] = useState<string[] | null>(null);
  const defaultRef = kindOf(kind).ref;
  const refs = picked ?? (defaultRef && constitution ? [`${constitution.slug}/${defaultRef}`] : []);
  const setRefs = (f: (r: string[]) => string[]) => setPicked(f(refs));

  const pickKind = (k: MotionKind) => {
    setKind(k);
    setRule(kindOf(k).rule);
    setSecret(secretByDefault(k));
    const ref = kindOf(k).ref;
    if (picked) setPicked(ref && constitution ? [...new Set([...picked, `${constitution.slug}/${ref}`])] : picked);
  };

  const save = () =>
    act.run(
      () =>
        api("/motions", {
          method: "POST",
          body: {
            kind,
            rule,
            secret,
            title: title.trim() || undefined,
            details: details.trim() || undefined,
            refs: refs.join(",") || undefined,
            closes_at: new Date(closes).toISOString(),
            ...(kind === "removal" ? { subject_member_id: Number(subject) } : {}),
            ...(kind === "appointment"
              ? application
                ? { application_id: application.id, appoint_department: department || undefined, appoint_title: position || undefined }
                : { appoint_name: name, appoint_email: email, appoint_department: department || undefined, appoint_title: position || undefined }
              : {}),
          },
        }),
      onOpened,
    );

  const k = kindOf(kind);
  const ready = (kind !== "removal" || subject) && (kind !== "appointment" || application || (name.trim() && email.trim())) && (kind === "appointment" || title.trim());
  return (
    <Sheet label="Open a motion" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">{application ? `Propose appointing ${application.name}` : "Open a motion"}</h2>
        {!application && (
          <Field label="What is it about?">
            <select className={inputCls} value={kind} onChange={(e) => pickKind(e.target.value as MotionKind)}>{MOTION_KINDS.filter(x => x.key !== "appointment" && x.key !== "removal").map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
          </Field>
        )}
        {k.hint && <p className="rounded-2xl bg-[#f2f5f9] px-4 py-3 text-slate-700">{k.hint}</p>}
        {kind === "removal" && (
          <Field label="Who is the petition about?">
            <select className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">Choose a board member</option>
              {(people.data?.members ?? []).filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}{p.title ? `, ${p.title}` : ""}</option>)}
            </select>
          </Field>
        )}
        {kind === "appointment" && (
          <div className="grid gap-5 sm:grid-cols-2">
            {!application && (
              <>
                <Field label="Their name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></Field>
                <Field label="Their Drexel email"><input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} /></Field>
              </>
            )}
            <Field label="Department (optional)"><input className={inputCls} value={department} onChange={(e) => setDepartment(e.target.value)} maxLength={100} /></Field>
            <Field label="Position (optional)"><input className={inputCls} value={position} onChange={(e) => setPosition(e.target.value)} maxLength={100} placeholder="Chair" /></Field>
            <p className="text-sm text-slate-600 sm:col-span-2">If the vote passes, they&apos;re added to the team with this department and position, and can sign in.</p>
          </div>
        )}
        <Field label={kind === "appointment" ? "Title (optional: made from the name and position)" : "The question the board votes on"}>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={kind === "amendment" ? "Amend §4.4 so vacancies are filled within 30 days" : ""} />
        </Field>
        <Field label="Details (optional)"><textarea className={`${inputCls} min-h-28`} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={5000} /></Field>
        <SectionPicker docs={governing} refs={refs} setRefs={setRefs} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="How it's decided">
            <select className={inputCls} value={rule} onChange={(e) => setRule(e.target.value as Rule)}>{RULES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
          </Field>
          <Field label="Voting closes">
            <input type="datetime-local" className={inputCls} value={closes} onChange={(e) => setCloses(e.target.value)} />
          </Field>
        </div>
        <p className="text-sm text-slate-600">{RULES.find((r) => r.key === rule)!.hint} It closes early once everyone has voted.</p>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
          <span>Secret ballot <span className="text-slate-600">(nobody, admins included, can see how anyone voted)</span></span>
        </label>
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy || !ready} onClick={save}>{act.busy ? "Opening…" : "Open the vote"}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Sheet>
  );
}
export { OpenSheet as OpenMotionSheet };

function SectionPicker({ docs, refs, setRefs }: { docs: LibraryDoc[]; refs: string[]; setRefs: (f: (r: string[]) => string[]) => void }) {
  const [docId, setDocId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const doc = docs.find((d) => d.id === docId) ?? docs[0];
  const sections = useLoad(() => (doc ? api<{ sections: DocSectionOut[] }>(`/library/${doc.id}`) : Promise.resolve({ sections: [] as DocSectionOut[] })), String(doc?.id ?? ""));
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = (sections.data?.sections ?? []).filter((s) => s.ref);
    return (q ? all.filter((s) => `${s.ref} ${s.title}`.toLowerCase().includes(q)) : all).slice(0, 8);
  }, [sections.data, query]);
  if (!docs.length) return <p className="text-sm text-slate-600">Add the constitution under Documents to link the sections a motion is about.</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-drexel-navy">Sections it&apos;s about (optional)</p>
      {refs.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {refs.map((r) => (
            <li key={r}>
              <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#e6eef7] px-3 text-sm font-semibold text-drexel-navy hover:bg-red-50 hover:text-red-800" onClick={() => setRefs((now) => now.filter((x) => x !== r))} aria-label={`Remove §${r.split("/")[1]}`}>
                §{r.split("/")[1]}<Icon name="close" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {docs.length > 1 && (
          <select className={`${inputCls} mt-0 w-auto`} value={doc?.id} onChange={(e) => setDocId(Number(e.target.value))} aria-label="Document">{docs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select>
        )}
        <input className={`${inputCls} mt-0 flex-1`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Find a section of ${doc?.title ?? "the constitution"}: “vacancy”, “4.4”`} aria-label="Find a section" />
      </div>
      {query.trim() && (
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200">
          {shown.map((s) => {
            const key = `${doc!.slug}/${s.anchor}`;
            return (
              <li key={key}>
                <button type="button" disabled={refs.includes(key)} className="flex min-h-11 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f5f9] disabled:opacity-50" onClick={() => (setRefs((now) => [...now, key]), setQuery(""))}>
                  <span className="font-semibold">§{s.ref}</span> {s.title}
                </button>
              </li>
            );
          })}
          {!shown.length && <li className="px-3 py-2.5 text-sm text-slate-600">No section matches.</li>}
        </ul>
      )}
    </div>
  );
}
