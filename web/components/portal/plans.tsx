"use client";

import { useState } from "react";
import { api, DEPARTMENTS, type Me } from "./api";
import { Button, Field, inputCls, Notice, Panel, Sheet, useAction, useLoad } from "./ui";
import { EventSwarm } from "./event-swarm";
import { WorkflowTasks } from "./workflow-tasks";

type Step = { key: string; title: string; help: string; owner: string; link: boolean; due: string; state: "todo" | "done" | "na"; url: string | null; note: string | null; done_by: string | null; done_at: string | null; late: boolean; soon: boolean };
type Plan = { id: number; title: string; event_date: string; level: 1 | 2 | 3; department: string; lead_member_id: number | null; lead_name: string | null; needs_purchase: number; status: "planning" | "done" | "canceled"; notes: string | null; steps: Step[]; collaboration_only?: boolean };
type Data = { swarmEnabled?: boolean; today: string; slLead: Record<1 | 2 | 3, number>; leadConfirmed: boolean; members: { id: number; name: string; department: string | null }[]; plans: Plan[] };

// Use the level Drexel Student Life assigns in DragonLink. Level 2 and up adds President and EVP approval.
const LEVELS: Record<1 | 2 | 3, string> = { 1: "Level 1", 2: "Level 2 (adds President and EVP approval)", 3: "Level 3 (adds President and EVP approval)" };
const day = (ymd: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`));

export function Plans({ me }: { me: Me }) {
  const { data, error, reload } = useLoad(() => api<Data>("/plans"));
  const [open, setOpen] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [planningWarning, setPlanningWarning] = useState("");
  const [show, setShow] = useState<"planning" | "all">("planning");
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p className="text-slate-600">Loading…</p>;

  const plans = data.plans.filter((p) => show === "all" || p.status === "planning");
  const mine = data.plans
    .filter((p) => p.status === "planning")
    .flatMap((p) => p.steps.filter((s) => s.state === "todo" && (s.owner === me.department || (p.lead_member_id === me.id && s.owner === p.department))).map((s) => ({ p, s })))
    .sort((a, b) => a.s.due.localeCompare(b.s.due));
  const current = data.plans.find((p) => p.id === open) ?? null;

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-lg text-slate-700">
        One plan per GSA event. Each step has an owner and a due date from the Org Design guide. Student Life submits the DragonLink event form, Finance the SORC purchase request, and the running department does the rest.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => setCreating(true)}>New event plan</Button>
        <Button variant="quiet" onClick={() => setShow(show === "all" ? "planning" : "all")}>{show === "all" ? "Show active only" : "Show done and canceled too"}</Button>
      </div>

      {planningWarning && <Notice>{planningWarning}</Notice>}
      {mine.length > 0 && (
        <Panel title="Your steps">
          <ul className="divide-y divide-slate-200">
            {mine.slice(0, 12).map(({ p, s }) => (
              <li key={`${p.id}-${s.key}`}>
                <button type="button" onClick={() => setOpen(p.id)} className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left hover:bg-slate-50">
                  <span><span className="font-semibold text-drexel-navy">{s.title}</span> <span className="text-slate-600">· {p.title}</span></span>
                  <Due s={s} />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {plans.length === 0 ? (
        <p className="text-slate-600">No event plans yet. Start one as soon as an event is agreed at your department meeting.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {plans.map((p) => {
            const active = p.steps.filter((s) => s.state !== "na");
            const done = active.filter((s) => s.state === "done").length;
            const late = p.steps.filter((s) => s.late).length;
            const soon = p.steps.filter((s) => s.soon).length;
            return (
              <button key={p.id} type="button" onClick={() => setOpen(p.id)} className="rounded-3xl border border-slate-200 bg-white p-5 text-left hover:border-drexel-blue">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-xl font-semibold text-drexel-navy">{p.title}</h3>
                  {p.status !== "planning" && <span className="rounded-full bg-slate-100 px-3 py-1 text-sm capitalize">{p.status}</span>}
                </div>
                <p className="mt-1 text-slate-600">{day(p.event_date)} · Level {p.level} · {p.department}{p.lead_name ? ` · Lead: ${p.lead_name}` : ""}</p>
                <div className="mt-4 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-drexel-blue" style={{ width: `${active.length ? (done / active.length) * 100 : 0}%` }} /></div>
                <div className="mt-3 flex flex-wrap gap-2 text-sm">
                  <span>{done} of {active.length} steps done</span>
                  {late > 0 && <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-semibold text-red-800">{late} late</span>}
                  {soon > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900">{soon} due this week</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {me.role === "admin" && <LeadSetting value={data.slLead} confirmed={data.leadConfirmed} onSaved={reload} />}
      {creating && <NewPlan me={me} swarmEnabled={!!data.swarmEnabled} members={data.members} onClose={() => setCreating(false)} onSaved={(id, warning) => { setPlanningWarning(warning ?? ""); setCreating(false); reload(); setOpen(id); }} />}
      {current && <PlanSheet me={me} plan={current} members={data.members} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}

function Due({ s }: { s: Step }) {
  const cls = s.state === "done" ? "bg-green-100 text-green-900" : s.state === "na" ? "bg-slate-100 text-slate-600" : s.late ? "bg-red-100 text-red-800" : s.soon ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700";
  const text = s.state === "done" ? "Done" : s.state === "na" ? "Not needed" : `${s.late ? "Late, was due" : "Due"} ${day(s.due)}`;
  return <span className={`rounded-full px-3 py-1 text-sm font-semibold ${cls}`}>{text}</span>;
}

function NewPlan({ me, swarmEnabled, members, onClose, onSaved }: { me: Me; swarmEnabled: boolean; members: Data["members"]; onClose: () => void; onSaved: (id: number, warning?: string) => void }) {
  const act = useAction();
  const [f, setF] = useState({ title: "", event_date: "", level: 1, department: me.department ?? "", lead_member_id: me.id, needs_purchase: true, notes: "" });
  const [generate, setGenerate] = useState(swarmEnabled);
  const [hints, setHints] = useState({ category: "other", publicity: true, volunteers: true, equipment: false, partnerships: false });
  const save = () => act.run(async () => {
    const { id } = await api<{ id: number }>("/plans", { method: "POST", body: f });
    let warning: string | undefined;
    if (swarmEnabled && generate) {
      try { await api(`/plans/${id}/swarm`, { method: "POST", body: { action: "plan", hints } }); }
      catch { warning = "Event created. The task proposal could not be generated; open the event to retry. No additional tasks were assigned."; }
    }
    onSaved(id, warning);
  });
  return (
    <Sheet label="New event plan" onClose={onClose}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-2xl font-semibold text-drexel-navy">New event plan</h2>
        <Field label="Event name"><input className={inputCls} maxLength={150} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Event date"><input type="date" className={inputCls} value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} /></Field>
          <Field label="Event level (Drexel Student Life)">
            <select className={inputCls} value={f.level} onChange={(e) => setF({ ...f, level: Number(e.target.value) })}>
              {([1, 2, 3] as const).map((l) => <option key={l} value={l}>{LEVELS[l]}</option>)}
            </select>
          </Field>
          <Field label="Department running it">
            <select className={inputCls} disabled={me.role !== "admin"} value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })}>
              {[...new Set([...(me.department ? [me.department] : []), ...DEPARTMENTS])].map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="Lead">
            <select className={inputCls} value={f.lead_member_id} onChange={(e) => setF({ ...f, lead_member_id: Number(e.target.value) })}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.department ? ` (${m.department})` : ""}</option>)}
            </select>
          </Field>
        </div>
        <label className="flex items-center gap-3"><input type="checkbox" className="size-5" checked={f.needs_purchase} onChange={(e) => setF({ ...f, needs_purchase: e.target.checked })} /> Needs a purchase (food, supplies, tickets, vendors)</label>
        <Field label="Notes (optional, no personal data)"><textarea className={`${inputCls} min-h-24`} maxLength={2000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        {swarmEnabled && <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={generate} onChange={e => setGenerate(e.target.checked)} /> Generate departmental task proposals after creation</label>
          {generate && <><Field label="Event category"><select className={inputCls} value={hints.category} onChange={e => setHints({...hints,category:e.target.value})}><option value="other">General</option><option value="social">Social</option><option value="academic">Academic</option><option value="advocacy">Advocacy</option><option value="service">Service</option></select></Field>
          {([["publicity","Publicity"],["volunteers","Volunteers"],["equipment","Equipment"],["partnerships","External partnerships"]] as const).map(([key,label])=><label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hints[key]} onChange={e=>setHints({...hints,[key]:e.target.checked})}/>{label}</label>)}
          <p className="text-sm text-slate-600">Review proposals in the plan before assigning tasks. Existing mandatory steps stay in place.</p></>}
        </div>}
        {act.error && <Notice>{act.error}</Notice>}
        <Button disabled={act.busy || !f.title.trim() || !f.event_date} onClick={save}>{act.busy ? "Creating plan…" : "Create plan"}</Button>
        <p className="text-sm text-slate-600">Student Life is told right away so the DragonLink event form is not missed{f.needs_purchase ? ", and Finance about the purchase request" : ""}.</p>
      </div>
    </Sheet>
  );
}

function PlanSheet({ me, plan: p, members, onClose, onSaved }: { me: Me; plan: Plan; members: Data["members"]; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const canEdit = !p.collaboration_only && (me.role === "admin" || me.department === p.department || me.id === p.lead_member_id);
  const [taskRefresh, setTaskRefresh] = useState(0);
  const [links, setLinks] = useState<Record<string, string>>(() => Object.fromEntries(p.steps.map((s) => [s.key, s.url ?? ""])));
  const tick = (s: Step, state: Step["state"]) => act.run(() => api(`/plans/${p.id}/steps`, { method: "POST", body: { step: s.key, state, link: links[s.key] || null } }), onSaved);
  const patch = (body: Record<string, unknown>) => act.run(() => api(`/plans/${p.id}`, { method: "PATCH", body }), onSaved);
  const mayTick = (s: Step) => me.role === "admin" || me.department === s.owner || (s.owner === p.department && me.id === p.lead_member_id);

  return (
    <Sheet label={p.title} onClose={onClose}>
      <div className="space-y-6 p-6 sm:p-8">
        <div>
          <h2 className="text-2xl font-semibold text-drexel-navy">{p.title}</h2>
          <p className="mt-1 text-slate-600">{day(p.event_date)} · Level {p.level} · {p.department}{p.lead_name ? ` · Lead: ${p.lead_name}` : ""}</p>
          {p.notes && <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-slate-700">{p.notes}</p>}
        </div>
        {act.error && <Notice>{act.error}</Notice>}
        <ol className="space-y-3">
          {p.steps.map((s) => (
            <li key={s.key} className={`rounded-2xl border p-4 ${s.late ? "border-red-300 bg-red-50" : "border-slate-200 bg-white"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-drexel-navy">{s.title}</p>
                  <p className="text-sm text-slate-600">{s.owner} · {s.help}</p>
                </div>
                <Due s={s} />
              </div>
              {s.url && s.state === "done" && <a className="mt-2 inline-block text-drexel-blue underline" href={s.url} target="_blank" rel="noreferrer">Open link</a>}
              {s.state !== "todo" && s.done_by && <p className="mt-1 text-sm text-slate-500">By {s.done_by}</p>}
              {mayTick(s) && p.status === "planning" && (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  {s.link && s.state === "todo" && (
                    <Field label="Link (optional, https://)" className="min-w-64 flex-1"><input className={inputCls} value={links[s.key]} onChange={(e) => setLinks({ ...links, [s.key]: e.target.value })} /></Field>
                  )}
                  {s.state === "todo" ? (
                    <>
                      <Button disabled={act.busy} onClick={() => tick(s, "done")}>Mark done</Button>
                      <Button variant="quiet" disabled={act.busy} onClick={() => tick(s, "na")}>Not needed</Button>
                    </>
                  ) : (
                    <Button variant="quiet" disabled={act.busy} onClick={() => tick(s, "todo")}>Undo</Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
        <WorkflowTasks planId={p.id} refreshKey={String(taskRefresh)+p.event_date+p.status} onSaved={onSaved} />
        {!p.collaboration_only && canEdit && <EventSwarm key={p.id} plan={p} canEdit={canEdit} onSaved={()=>{setTaskRefresh(v=>v+1);onSaved();}} />}
        {canEdit && (
          <Panel title="Change the plan">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Event date"><input type="date" className={inputCls} defaultValue={p.event_date} onBlur={(e) => e.target.value && e.target.value !== p.event_date && patch({ event_date: e.target.value })} /></Field>
              <Field label="Level">
                <select className={inputCls} value={p.level} onChange={(e) => patch({ level: Number(e.target.value) })}>
                  {([1, 2, 3] as const).map((l) => <option key={l} value={l}>{LEVELS[l]}</option>)}
                </select>
              </Field>
              <Field label="Lead">
                <select className={inputCls} value={p.lead_member_id ?? ""} onChange={(e) => patch({ lead_member_id: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">No lead</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </Field>
              <label className="flex items-center gap-3 self-end pb-3"><input type="checkbox" className="size-5" checked={Boolean(p.needs_purchase)} onChange={(e) => patch({ needs_purchase: e.target.checked })} /> Needs a purchase</label>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              {p.status === "planning" ? (
                <>
                  <Button variant="quiet" disabled={act.busy} onClick={() => patch({ status: "done" })}>Mark event finished</Button>
                  <Button variant="danger" disabled={act.busy} onClick={() => patch({ status: "canceled" })}>Cancel event</Button>
                </>
              ) : (
                <Button variant="quiet" disabled={act.busy} onClick={() => patch({ status: "planning" })}>Reopen</Button>
              )}
            </div>
          </Panel>
        )}
      </div>
    </Sheet>
  );
}

function LeadSetting({ value, confirmed, onSaved }: { value: Data["slLead"]; confirmed: boolean; onSaved: () => void }) {
  const act = useAction();
  const [v, setV] = useState(value);
  return (
    <Panel title="Drexel Student Life lead time (admins)">
      <p className="mb-4 text-slate-700">
        How many days before an event Student Life needs the DragonLink event form, by level. GSA deadlines are set two weeks earlier for level 1 and a month earlier for higher levels.
        {!confirmed && <strong className="text-red-800"> These are starting guesses. Please confirm them with Student Life.</strong>}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        {([1, 2, 3] as const).map((l) => (
          <Field key={l} label={`Level ${l} (days)`}><input type="number" min={0} max={120} className={`${inputCls} w-28`} value={v[l]} onChange={(e) => setV({ ...v, [l]: Number(e.target.value) })} /></Field>
        ))}
        <Button disabled={act.busy} onClick={() => act.run(() => api("/settings/sl-lead", { method: "PUT", body: v }), onSaved)}>Save</Button>
      </div>
      {act.error && <Notice>{act.error}</Notice>}
    </Panel>
  );
}
