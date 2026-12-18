"use client";

import { useRef, useState, type ReactNode } from "react";
import { api, DEPARTMENTS, easternToday, photoUrl, type Deadline, type Grant, type Me, type Member, type TrainingData } from "./api";
import { needsDoing } from "./calendar-rules";
import { fromNow, needsAttention, withoutChair, type Attention, type Section } from "./home-data";
import { Horizon, longDay } from "./horizon";
import { Icon } from "./icons";
import { Avatar, hue, Ring } from "./look";
import type { PersonChecklist } from "./checklists";
import type { OfficeRow } from "./office-rules";
import { missingFrom } from "./profile-fields";
import { RESOURCES } from "./resources";
import { Button, Notice, useAction, useLoad } from "./ui";
import { programOf } from "./award-rules";
import { money } from "./finance-rules";
import { waitingFor, type Motion } from "./votes";
import { timeLeft } from "./vote-rules";

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
const pill = "inline-flex min-h-11 items-center gap-2 rounded-full bg-white/12 px-4 font-semibold text-white transition-colors hover:bg-white hover:text-drexel-navy";

type Loaded = { deadlines: Deadline[]; members: Member[]; training: TrainingData; grants: Grant[]; newRequests: number; office: OfficeRow[]; checklists: PersonChecklist[]; votes: Motion[]; spending: { n: number; cents: number }; reviews: { id: number; program: string; review_due: string | null; infoready: string | null }[] };

export function Home({ me, go, addDate }: { me: Me; go: (s: Section) => void; addDate: () => void }) {
  const admin = me.role === "admin";
  const act = useAction();
  const card = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const data = useLoad<Loaded>(async () => {
    const [deadlines, members, training, access, requests, office, checklists, motions, finance, reviews] = await Promise.all([
      api<{ deadlines: Deadline[] }>("/deadlines"),
      api<{ members: Member[] }>("/members"),
      api<TrainingData>("/training"),
      admin ? api<{ grants: Grant[] }>("/access?open=1") : null,
      admin ? api<{ counts: Record<string, number> }>("/requests?status=open") : null,
      admin ? api<{ rows: OfficeRow[] }>("/office") : null,
      admin ? api<{ people: PersonChecklist[] }>("/checklists") : null,
      api<{ motions: Motion[] }>("/motions").catch(() => null),
      admin || me.tools?.finance === "manage" ? api<{ spend: { status: string; amount_cents: number }[] }>("/finance").catch(() => null) : null,
      api<{ awards: Loaded["reviews"] }>("/awards?mine=1").catch(() => null),
    ]);
    const asked = (finance?.spend ?? []).filter((s) => s.status === "requested");
    return { deadlines: deadlines.deadlines, members: members.members, training, grants: access?.grants ?? [], newRequests: requests?.counts.new ?? 0, office: office?.rows ?? [], checklists: checklists?.people ?? [], votes: waitingFor(motions?.motions ?? []), spending: { n: asked.length, cents: asked.reduce((n, s) => n + s.amount_cents, 0) }, reviews: reviews?.awards ?? [] };
  }, me.role);
  const d = data.data;
  const today = easternToday();

  const upcoming = d?.deadlines.filter((x) => x.due_on >= today) ?? [];
  // A task assigned to you comes first, then your department's next date.
  // Holidays stay on the timeline but never take the spotlight.
  const working = upcoming.filter((x) => x.kind !== "holiday");
  const mine = working.find((x) => x.assignees?.some((p) => p.id === me.id)) ?? working.find((x) => x.department === me.department);
  const focus = upcoming.find((x) => x.id === picked) ?? (admin ? working[0] : (mine ?? working[0])) ?? upcoming[0];
  const attention = admin && d
    ? needsAttention({ today, departments: DEPARTMENTS, members: d.members, openGrants: d.grants, training: d.training, deadlines: d.deadlines, newRequests: d.newRequests, office: d.office, checklists: d.checklists })
    : [];
  const headline = !d
    ? "Opening your board…"
    : admin && attention.length
      ? `${attention.length === 1 ? "One thing needs" : `${["Zero", "One", "Two", "Three", "Four", "Five", "Six"][attention.length]} things need`} you.`
      : mine && !admin
        ? `${me.department} is up ${fromNow(today, mine.due_on)}.`
        : upcoming[0]
          ? `The next date is ${fromNow(today, upcoming[0].due_on)}.`
          : "Nothing is due.";

  return (
    <>
      <section className="bg-drexel-navy px-5 pt-4 pb-8 text-white sm:px-8 lg:px-10 lg:pt-6">
        <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <div>
            <h1 className="text-[clamp(2.4rem,1.6rem+3vw,3.6rem)] leading-[1.02]! font-medium tracking-[-0.035em]! text-white">
              <span className="block text-[#9fc3e6]">{greeting()}, {me.name.split(" ")[0]}.</span>
              {headline}
            </h1>
            <ul className="mt-7 flex flex-wrap gap-2.5" aria-label="Shortcuts">
              <li><button type="button" className={pill} onClick={addDate}><Icon name="plus" />Add a date</button></li>
              {RESOURCES.filter((r) => r.href || r.section).map((r) => (
                <li key={r.title}>
                  {r.href ? <a className={pill} href={r.href} target="_blank" rel="noreferrer">{r.title}<Icon name="out" /></a> : <button type="button" className={pill} onClick={() => go(r.section!)}><Icon name="receipt" />{r.title}</button>}
                </li>
              ))}
            </ul>
          </div>
          {focus && (
            <article ref={card} aria-live="polite" className="flex scroll-mt-5 flex-col rounded-3xl p-6 text-drexel-navy-dark transition-colors duration-300" style={{ background: hue(focus.department).bright }}>
              <p className="font-semibold">{longDay(focus.due_on)}, {fromNow(today, focus.due_on)}</p>
              <h2 className="mt-2 text-[1.65rem] font-semibold text-drexel-navy-dark!">{focus.title}</h2>
              <p className="mt-2">{[focus.department ?? "Whole board", focus.notes].filter(Boolean).join(". ")}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                {(focus.can !== false || focus.can_status) && needsDoing(focus.kind) && (
                  <button type="button" disabled={act.busy} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-drexel-navy-dark px-4 font-semibold text-white hover:bg-drexel-blue disabled:opacity-60" onClick={() => act.run(() => api(`/deadlines/${focus.id}`, { method: "PATCH", body: { done: true } }), () => (setPicked(null), data.reload()))}>
                    <Icon name="check" />Mark done
                  </button>
                )}
                <button type="button" className="inline-flex min-h-11 items-center rounded-full px-4 font-semibold hover:bg-black/10" onClick={() => go("calendar")}>Open calendar</button>
              </div>
              {act.error && <p role="alert" className="mt-3 font-semibold">{act.error}</p>}
            </article>
          )}
        </div>
        <div className="mt-8">{d && <Horizon dates={upcoming} today={today} selected={focus?.id ?? null} onSelect={(id) => { setPicked(id); card.current?.scrollIntoView({ block: "nearest" }); }} />}</div>
      </section>

      {data.error && <div className="px-5 py-8 sm:px-8 lg:px-10"><Notice>{data.error}</Notice></div>}
      {d && (
        <div className="space-y-12 px-5 py-10 sm:px-8 lg:px-10 lg:py-12">
          {d.votes.length > 0 && (
            <section aria-labelledby="your-vote" className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-drexel-gold/25 p-6">
              <div className="min-w-0">
                <h2 id="your-vote" className="text-[1.6rem] font-semibold text-drexel-navy">{d.votes.length === 1 ? "A vote is waiting for you" : `${d.votes.length} votes are waiting for you`}</h2>
                <ul className="mt-2 space-y-1 text-slate-800">
                  {d.votes.slice(0, 3).map((v) => <li key={v.id}><strong>{v.title}</strong>, closes in {timeLeft(v.closes_at)}</li>)}
                </ul>
              </div>
              <Button className="gap-2" onClick={() => go("votes")}>Vote now<Icon name="arrow" className="size-4" /></Button>
            </section>
          )}
          {d.reviews.length > 0 && (
            <section aria-labelledby="reviews-waiting" className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-drexel-gold/25 p-6">
              <div className="min-w-0">
                <h2 id="reviews-waiting" className="text-[1.6rem] font-semibold text-drexel-navy">{d.reviews.length === 1 ? "A funding review is waiting for you" : `${d.reviews.length} funding reviews are waiting for you`}</h2>
                <ul className="mt-2 space-y-1 text-slate-800">
                  {d.reviews.slice(0, 3).map((r) => <li key={r.id}><strong>{programOf(r.program).label}</strong>{r.infoready ? ` (InfoReady ${r.infoready})` : ""}{r.review_due ? `, due ${new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${r.review_due}T12:00:00Z`))}` : ""}</li>)}
                </ul>
                <p className="mt-1 text-sm text-slate-700">Review in InfoReady by the deadline, or Graduate Studies decides without GSA.</p>
              </div>
              <a href="#departments/academic-affairs/funding" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-drexel-navy px-6 font-semibold text-white">Open funding reviews<Icon name="arrow" className="size-4" /></a>
            </section>
          )}
          {d.spending.n > 0 && (
            <section aria-labelledby="spend-waiting" className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-[#e6eef7] p-6">
              <div className="min-w-0">
                <h2 id="spend-waiting" className="text-[1.6rem] font-semibold text-drexel-navy">{d.spending.n === 1 ? "A spending request is" : `${d.spending.n} spending requests are`} waiting for Finance</h2>
                <p className="mt-1 text-slate-800">{money(d.spending.cents)} in all. Approve, decline or ask about them in Finance.</p>
              </div>
              <Button className="gap-2" onClick={() => go("finance")}>Open Finance<Icon name="arrow" className="size-4" /></Button>
            </section>
          )}
          {admin && (
            <section aria-labelledby="needs-you">
              <div className="flex flex-wrap items-baseline gap-x-4">
                <h2 id="needs-you" className="text-[2rem] font-semibold text-drexel-navy">Needs you</h2>
                <p className="text-slate-600">Only portal admins see this</p>
              </div>
              {attention.length === 0 && <p className="mt-3 text-lg">Nothing needs you right now.</p>}
              <ul className={`mt-6 grid gap-x-10 gap-y-9 md:grid-cols-2 ${attention.length === 4 ? "" : "xl:grid-cols-3"}`}>
                {attention.map((a) => (
                  <li key={a.kind} className="flex flex-col items-start">
                    <div className="flex min-h-14 items-center"><Evidence item={a} data={d} /></div>
                    <h3 className="mt-4 text-[1.3rem] font-semibold text-drexel-navy">{a.title}</h3>
                    <p className="mt-1.5 mb-4 text-slate-700">{a.detail}</p>
                    <Button variant="quiet" className="mt-auto gap-2" onClick={() => go(a.section)}>{a.action}<Icon name="arrow" className="size-4" /></Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
            <MyTraining data={d.training} go={go} />
            <MyDepartment me={me} members={d.members} go={go} />
          </div>
        </div>
      )}
    </>
  );
}

/** Shows the thing itself rather than a count: the empty seats, the open doors, the people and how far along they are. */
function Evidence({ item, data }: { item: Attention; data: Loaded }) {
  const photoOf = (id: number) => photoUrl(data.members.find((m) => m.id === id) ?? { id, photo: null });
  const mark = "grid size-11 place-items-center rounded-2xl bg-drexel-gold text-drexel-navy";
  if (item.kind === "chairs") {
    const empty = new Set(withoutChair(DEPARTMENTS, data.members));
    return (
      <ul aria-hidden="true" className="flex gap-1.5">
        {DEPARTMENTS.filter((x) => x !== "Executive").map((x) =>
          empty.has(x) ? (
            <li key={x} title={`${x}: no chair listed`} className="grid size-11 place-items-center rounded-2xl border-2 border-dashed border-[#a87f00] bg-drexel-gold/30 text-drexel-navy"><Icon name="plus" /></li>
          ) : (
            <li key={x} title={x} className="grid size-11 place-items-center rounded-2xl" style={{ background: hue(x).tint, color: hue(x).deep }}><Icon name="check" /></li>
          ),
        )}
      </ul>
    );
  }
  if (item.kind === "access") {
    const systems = new Set(data.grants.filter((g) => !g.member_active).map((g) => `${g.member_id}:${g.system}`));
    return <div aria-hidden="true" className="flex gap-1.5">{[...systems].slice(0, 6).map((s) => <span key={s} className={mark}><Icon name="unlocked" /></span>)}</div>;
  }
  if (item.kind === "profiles") {
    const people = data.members.filter((m) => m.active && missingFrom(m).length);
    return (
      <div className="flex items-center gap-1" aria-hidden="true">
        {people.slice(0, 6).map((m) => <Avatar key={m.id} name={m.name} department={m.department} photo={photoUrl(m)} done={1 - missingFrom(m).length / 6} size={50} />)}
        {people.length > 6 && <span className="pl-1 font-semibold">+{people.length - 6}</span>}
      </div>
    );
  }
  if (item.kind === "training" && data.training.matrix) {
    const { members, completions } = data.training.matrix;
    const required = new Set(data.training.modules.filter((m) => m.required).map((m) => m.id));
    const people = members
      .map((m) => ({ ...m, done: completions.filter((c) => c.member_id === m.id && required.has(c.module_id)).length / required.size }))
      .filter((m) => m.done < 1);
    return (
      <div className="flex items-center gap-1" aria-hidden="true">
        {people.slice(0, 6).map((m) => <Avatar key={m.id} name={m.name} department={m.department} done={m.done} photo={photoOf(m.id)} size={50} />)}
        {people.length > 6 && <span className="pl-1 font-semibold">+{people.length - 6}</span>}
      </div>
    );
  }
  if (item.kind === "checklists") {
    const people = data.checklists.filter((c) => c.items.some((i) => i.state === "open"));
    return (
      <div className="flex items-center gap-1" aria-hidden="true">
        {people.slice(0, 6).map((p) => <Avatar key={p.id} name={p.name} department={p.department} photo={photoUrl(p)} done={p.items.filter((i) => i.state !== "open").length / p.items.length} size={50} />)}
        {people.length > 6 && <span className="pl-1 font-semibold">+{people.length - 6}</span>}
      </div>
    );
  }
  if (item.kind === "office") {
    const ids = [...new Set(data.office.filter((r) => r.status === "requested" || r.status === "removing" || (r.status === "active" && !r.member_active)).map((r) => r.member_id))];
    if (ids.length) {
      return (
        <div className="flex items-center gap-1" aria-hidden="true">
          {ids.slice(0, 6).map((id) => {
            const r = data.office.find((x) => x.member_id === id)!;
            return <Avatar key={id} name={r.member_name} department={data.members.find((m) => m.id === id)?.department} photo={photoOf(id)} size={50} />;
          })}
        </div>
      );
    }
    return <span aria-hidden="true" className={mark}><Icon name="unlocked" /></span>;
  }
  return <span aria-hidden="true" className={mark}><Icon name={item.kind === "requests" ? "receipt" : "calendar"} /></span>;
}

function Card({ background, title, action, onAction, children }: { background: string; title: string; action: string; onAction: () => void; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-[2rem] p-6 sm:p-8" style={{ background }}>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="text-[1.6rem] font-semibold text-drexel-navy">{title}</h2>
        <button type="button" className="inline-flex min-h-11 items-center gap-2 font-semibold text-drexel-navy hover:underline" onClick={onAction}>{action}<Icon name="arrow" className="size-4" /></button>
      </div>
      {children}
    </section>
  );
}

function MyTraining({ data, go }: { data: TrainingData; go: (s: Section) => void }) {
  const required = data.modules.filter((m) => m.required);
  const done = new Set(data.completed.map((c) => c.module_id));
  const n = required.filter((m) => done.has(m.id)).length;
  const next = required.find((m) => !done.has(m.id));
  return (
    <Card background="#dcebf9" title="Your training" action="All training" onAction={() => go("training")}>
      <div className="mt-5 grid items-center gap-x-9 gap-y-6 sm:grid-cols-[auto_minmax(0,1fr)]">
        <div className="relative grid size-40 place-items-center text-drexel-blue">
          <Ring value={required.length ? n / required.length : 1} size={160} width={14} className="absolute inset-0" />
          <p className="text-center text-drexel-navy"><span className="block text-[2.6rem] leading-none font-semibold tracking-tight">{n} of {required.length}</span><span className="text-[0.95rem]">required</span></p>
        </div>
        <ul className="space-y-1">
          {required.map((m) => (
            <li key={m.id} className="flex min-h-11 items-center gap-3">
              <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full ${done.has(m.id) ? "bg-drexel-blue text-white" : "border-2 border-drexel-blue/50"}`}>{done.has(m.id) && <Icon name="check" className="size-4" />}</span>
              <span className={`min-w-0 flex-1 ${done.has(m.id) ? "text-slate-700" : "font-semibold text-drexel-navy"}`}>{m.title}<span className="sr-only">{done.has(m.id) ? ", done" : ", not done"}</span></span>
              {m.id === next?.id && <Button onClick={() => go("training")}>{n ? "Continue" : "Start"}</Button>}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function MyDepartment({ me, members, go }: { me: Me; members: Member[]; go: (s: Section) => void }) {
  const team = members.filter((m) => m.active && me.department && m.department === me.department);
  return (
    <Card background={hue(me.department).tint} title={me.department ?? "Your department"} action="All departments" onAction={() => go("departments")}>
      {!me.department && <p className="mt-4">Ask a portal admin to add your department to the roster.</p>}
      <ul className="mt-5 space-y-4">
        {team.map((m) => (
          <li key={m.id} className="flex items-center gap-4">
            <span className="rounded-full bg-white p-1"><Avatar name={m.name} department={m.department} photo={photoUrl(m)} size={48} /></span>
            <span><span className="block text-lg font-semibold text-drexel-navy">{m.name}</span><span className="block text-slate-700">{m.title}</span></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
