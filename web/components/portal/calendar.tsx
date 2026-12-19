"use client";

import { useMemo, useState } from "react";
import { api, day, easternToday, type Me, type Member } from "./api";
import { Deadlines } from "./deadlines";
import { Avatar } from "./look";
import { Button, Chip, inputCls, Notice, Panel, Sheet, useAction, useLoad } from "./ui";

type Occ = { event_id: string; key: string | null; title: string; slug: string | null; status: string; startsAt: string; endsAt: string | null; venue: string | null; owner: string | null };
type Lead = { event_id: string; member_id: number; name: string; department: string | null };
type Task = { id: number; event_id: string; title: string; due_on: string | null; owner_member_id: number | null; owner_name: string | null; done_at: string | null };
type DL = { id: number; title: string; due_on: string; category: string; done_at: string | null };
type Data = { events: Occ[]; leads: Lead[]; tasks: Task[]; deadlines: DL[]; warning: string | null };

const TZ = "America/New_York";
const ymd = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
const time = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const monthName = (y: number, m: number) => new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, m, 1));

/** Fall and spring terms at Drexel, for the "term" view. Quarter dates differ by program, so this is a guide. */
function termRange(today: string): { label: string; from: string; to: string } {
  const [y, m] = today.split("-").map(Number);
  if (m >= 9) return { label: `Fall ${y}`, from: `${y}-09-01`, to: `${y}-12-31` };
  if (m <= 3) return { label: `Winter ${y}`, from: `${y}-01-01`, to: `${y}-03-31` };
  if (m <= 6) return { label: `Spring ${y}`, from: `${y}-04-01`, to: `${y}-06-30` };
  return { label: `Summer ${y}`, from: `${y}-07-01`, to: `${y}-08-31` };
}

export function Calendar({ me }: { me: Me }) {
  const today = easternToday();
  const [view, setView] = useState<"month" | "term" | "mine">("month");
  const [cursor, setCursor] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const range = useMemo(() => {
    if (view === "month") {
      const last = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
      const mm = String(cursor.m + 1).padStart(2, "0");
      return { from: `${cursor.y}-${mm}-01`, to: `${cursor.y}-${mm}-${last}`, label: monthName(cursor.y, cursor.m) };
    }
    if (view === "term") return termRange(today);
    return { from: today, to: new Date(Date.parse(today) + 120 * 864e5).toISOString().slice(0, 10), label: "My next 4 months" };
  }, [view, cursor, today]);
  const { data, error, reload } = useLoad(() => api<Data>(`/calendar?from=${range.from}&to=${range.to}`), `${range.from}:${range.to}`);
  const [open, setOpen] = useState<Occ | null>(null);

  const mine = (o: Occ) => !!data?.leads.some((l) => l.event_id === o.event_id && l.member_id === me.id) || o.owner === me.department;
  const events = (data?.events ?? []).filter((o) => view !== "mine" || mine(o)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const shift = (n: number) => setCursor(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }));
  const myTasks = (data?.tasks ?? []).filter((t) => t.owner_member_id === me.id && !t.done_at);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Calendar view" className="flex gap-2">
          {(["month", "term", "mine"] as const).map((v) => (
            <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => setView(v)} className={`min-h-11 rounded-full px-5 font-semibold ${view === v ? "bg-drexel-navy text-white" : "bg-[#e6eef7] text-drexel-navy"}`}>
              {v === "month" ? "Month" : v === "term" ? "This term" : "Mine"}
            </button>
          ))}
        </div>
        {view === "month" && (
          <div className="ml-auto flex items-center gap-2">
            <Button variant="quiet" aria-label="Previous month" onClick={() => shift(-1)}>‹</Button>
            <span className="min-w-40 text-center font-semibold text-drexel-navy">{range.label}</span>
            <Button variant="quiet" aria-label="Next month" onClick={() => shift(1)}>›</Button>
          </div>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      {data?.warning && <Notice>{data.warning}</Notice>}

      {!!myTasks.length && (
        <Panel title="My tasks">
          <ul className="space-y-2">{myTasks.map((t) => <TaskRow key={t.id} t={t} event={data!.events.find((e) => e.event_id === t.event_id)?.title} onChange={reload} />)}</ul>
        </Panel>
      )}

      {view === "month" && data ? (
        <MonthGrid y={cursor.y} m={cursor.m} today={today} events={events} deadlines={data.deadlines} leads={data.leads} onOpen={setOpen} />
      ) : (
        <Panel title={range.label}>
          {!data ? <p role="status">Loading…</p> : !events.length ? <p className="text-slate-600">Nothing here yet.</p> : (
            <ul className="divide-y divide-slate-200">
              {events.map((o) => (
                <li key={`${o.event_id}-${o.key ?? ""}-${o.startsAt}`}>
                  <button type="button" onClick={() => setOpen(o)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 py-3 text-left hover:bg-white">
                    <span className="w-40 shrink-0 font-semibold text-drexel-navy">{day(ymd(o.startsAt))}</span>
                    <span className="min-w-0 flex-1">{o.title} <span className="text-sm text-slate-600">{time(o.startsAt)}</span></span>
                    {o.status !== "scheduled" && <Chip value="overdue" label={o.status} />}
                    <span className="flex -space-x-2">{data.leads.filter((l) => l.event_id === o.event_id).map((l) => <Avatar key={l.member_id} name={l.name} department={l.department} size={28} />)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <Deadlines me={me} />
      {open && data && <EventPanel o={open} me={me} data={data} onClose={() => setOpen(null)} onChange={reload} />}
    </div>
  );
}

function MonthGrid({ y, m, today, events, deadlines, leads, onOpen }: { y: number; m: number; today: string; events: Occ[]; deadlines: DL[]; leads: Lead[]; onOpen: (o: Occ) => void }) {
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => i - first + 1);
  const key = (d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return (
    <div className="overflow-x-auto rounded-3xl bg-[#f2f5f9] p-3 sm:p-5">
      <div className="grid min-w-[44rem] grid-cols-7 gap-1.5">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="px-2 pb-1 text-sm font-semibold text-slate-600">{d}</div>)}
        {cells.map((d, i) => {
          if (d < 1 || d > days) return <div key={i} />;
          const k = key(d);
          const evs = events.filter((o) => ymd(o.startsAt) === k);
          const dls = deadlines.filter((x) => x.due_on === k && !x.done_at);
          return (
            <div key={i} className={`min-h-28 rounded-2xl bg-white p-2 ${k === today ? "ring-2 ring-drexel-gold" : ""}`}>
              <p className={`text-sm font-semibold ${k === today ? "text-drexel-navy" : "text-slate-500"}`}>{d}</p>
              <ul className="mt-1 space-y-1">
                {evs.map((o) => (
                  <li key={`${o.event_id}-${o.key ?? ""}`}>
                    <button type="button" onClick={() => onOpen(o)} className={`w-full truncate rounded-lg px-2 py-1 text-left text-[0.8rem] font-semibold ${o.status === "canceled" ? "bg-slate-100 text-slate-500 line-through" : "bg-[#dbe8f6] text-drexel-navy hover:bg-[#c8dbf0]"}`}>
                      {time(o.startsAt)} {o.title}
                      {leads.some((l) => l.event_id === o.event_id) ? "" : " ·"}
                    </button>
                  </li>
                ))}
                {dls.map((x) => <li key={`d${x.id}`} className="truncate rounded-lg bg-amber-100 px-2 py-1 text-[0.8rem] text-amber-950">Due: {x.title}</li>)}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-slate-600">Events with a dot have no lead yet. Yellow items are deadlines.</p>
    </div>
  );
}

function TaskRow({ t, event, onChange }: { t: Task; event?: string; onChange: () => void }) {
  const act = useAction();
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl bg-white px-4 py-2">
      <input type="checkbox" className="size-5" aria-label={`Done: ${t.title}`} checked={!!t.done_at} disabled={act.busy} onChange={(e) => act.run(() => api(`/calendar/tasks/${t.id}`, { method: "PATCH", body: { done: e.target.checked } }), onChange)} />
      <span className={`flex-1 ${t.done_at ? "text-slate-500 line-through" : ""}`}>{t.title}{event ? <span className="text-sm text-slate-600"> · {event}</span> : null}</span>
      {t.due_on && <span className="text-sm text-slate-600">by {day(t.due_on)}</span>}
      {t.owner_name && <span className="text-sm text-slate-600">{t.owner_name}</span>}
      {act.error && <span className="text-sm text-red-800">{act.error}</span>}
    </li>
  );
}

function EventPanel({ o, me, data, onClose, onChange }: { o: Occ; me: Me; data: Data; onClose: () => void; onChange: () => void }) {
  const leads = data.leads.filter((l) => l.event_id === o.event_id);
  const tasks = data.tasks.filter((t) => t.event_id === o.event_id);
  const members = useLoad(() => api<{ members: Member[] }>("/members").catch(()=>api<{members:Member[]}>("/directory")));
  const act = useAction();
  const [task, setTask] = useState({ title: "", due_on: "", owner: "" });
  const amLead = leads.some((l) => l.member_id === me.id);
  const setLead = (memberId: number, lead: boolean) => act.run(() => api("/calendar/leads", { method: "POST", body: { event_id: o.event_id, member_id: memberId, lead, title: o.title } }), onChange);
  return (
    <Sheet label={o.title} onClose={onClose}>
      <div className="mx-auto max-w-2xl space-y-6 p-6 sm:p-10">
        <header>
          <p className="text-sm font-semibold text-slate-600">{day(ymd(o.startsAt))} · {time(o.startsAt)}{o.venue ? ` · ${o.venue}` : ""}</p>
          <h2 className="mt-1 text-3xl font-semibold text-drexel-navy">{o.title}</h2>
          <p className="mt-1 text-sm text-slate-600">{o.owner ? `${o.owner}` : "Added in Studio"}{o.status !== "scheduled" ? ` · ${o.status}` : ""}{o.slug ? <> · <a className="text-drexel-blue underline" href={`/events/${o.slug}/`} target="_blank" rel="noopener">public page</a></> : null}</p>
        </header>
        {act.error && <Notice>{act.error}</Notice>}
        <section>
          <h3 className="text-xl font-semibold text-drexel-navy">Leads</h3>
          <ul className="mt-3 space-y-2">
            {leads.map((l) => (
              <li key={l.member_id} className="flex items-center gap-3 rounded-2xl bg-[#f2f5f9] px-3 py-2">
                <Avatar name={l.name} department={l.department} size={32} />
                <span className="flex-1">{l.name}</span>
                <Button variant="quiet" disabled={act.busy} onClick={() => setLead(l.member_id, false)}>Remove</Button>
              </li>
            ))}
            {!leads.length && <li className="text-slate-600">No one is leading this yet.</li>}
          </ul>
          <div className="mt-3 flex flex-wrap gap-3">
            {!amLead && <Button disabled={act.busy} onClick={() => setLead(me.id, true)}>I&apos;ll lead this</Button>}
            {members.data && (
              <select aria-label="Add a lead" className={`${inputCls} mt-0! max-w-64`} value="" onChange={(e) => e.target.value && setLead(Number(e.target.value), true)}>
                <option value="">Add someone…</option>
                {members.data.members.filter((m) => m.active && !leads.some((l) => l.member_id === m.id)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            )}
          </div>
        </section>
        <section>
          <h3 className="text-xl font-semibold text-drexel-navy">Before and after</h3>
          <ul className="mt-3 space-y-2">{tasks.map((t) => <TaskRow key={t.id} t={t} onChange={onChange} />)}</ul>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-[1fr_10rem_12rem_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              act.run(() => api("/calendar/tasks", { method: "POST", body: { event_id: o.event_id, title: task.title, due_on: task.due_on || null, owner_member_id: task.owner ? Number(task.owner) : null } }), () => { setTask({ title: "", due_on: "", owner: "" }); onChange(); });
            }}
          >
            <input aria-label="Task" required maxLength={150} className={`${inputCls} mt-0!`} placeholder="e.g. Return the cooler" value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} />
            <input aria-label="Due" type="date" className={`${inputCls} mt-0!`} value={task.due_on} onChange={(e) => setTask({ ...task, due_on: e.target.value })} />
            <select aria-label="Owner" className={`${inputCls} mt-0!`} value={task.owner} onChange={(e) => setTask({ ...task, owner: e.target.value })}>
              <option value="">No owner</option>
              {members.data?.members.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <Button type="submit" disabled={act.busy}>Add</Button>
          </form>
        </section>
      </div>
    </Sheet>
  );
}
