"use client";

import { useState } from "react";
import { api, day, photoUrl, when, type Me } from "./api";
import { autoLabel, progress, type ChecklistKind, type Item, type Step } from "./checklist-rules";
import { Icon } from "./icons";
import { Avatar } from "./look";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";

export type PersonChecklist = {
  id: number;
  name: string;
  department: string | null;
  title: string | null;
  active: number;
  offboarded_at: string | null;
  created_at: string;
  photo: string | null;
  kind: ChecklistKind;
  items: Item[];
};
type Loaded = { people: PersonChecklist[]; steps: Step[] | null };
const NAME: Record<ChecklistKind, string> = { joining: "Joining the board", leaving: "Leaving the board" };

/** One person's steps. Admins tick, skip or clear any step; people tick their own steps that the portal can't check. */
export function Checklist({ person, me, onChange }: { person: PersonChecklist; me: Me; onChange: () => void }) {
  const act = useAction();
  const admin = me.role === "admin";
  const self = me.id === person.id;
  const { done, total } = progress(person.items);
  const mark = (step: Item, state: "done" | "skipped" | null) => act.run(() => api("/checklists/marks", { method: "PUT", body: { member_id: person.id, step_id: step.id, state } }), onChange);
  return (
    <div>
      {act.error && <Notice>{act.error}</Notice>}
      <ol className="divide-y divide-slate-200">
        {person.items.map((i) => {
          const mine = admin || (self && !i.auto);
          const ticked = i.state !== "open";
          return (
            <li key={i.id} className="flex items-start gap-3 py-3">
              <input
                type="checkbox"
                aria-label={i.title}
                className="mt-1 size-5 shrink-0 accent-drexel-navy"
                checked={ticked}
                disabled={act.busy || !mine || i.how === "auto"}
                onChange={(e) => mark(i, e.target.checked ? "done" : null)}
              />
              <div className="min-w-0 flex-1">
                <p className={`font-semibold ${ticked ? "text-slate-500" : "text-drexel-navy"}`}>
                  <span className={ticked ? "line-through decoration-slate-400" : ""}>{i.title}</span>
                  {i.state === "skipped" && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">Not needed</span>}
                </p>
                {i.detail && <p className="text-sm text-slate-700">{i.detail}</p>}
                <p className="text-xs text-slate-500">
                  {[i.owner, i.how === "auto" ? "Ticked by the portal" : i.how === "marked" ? `${i.state === "skipped" ? "Marked not needed" : "Ticked"} by ${i.marked_by} ${when(i.marked_at)}` : i.auto ? `Ticks itself: ${autoLabel(i.auto)}` : null].filter(Boolean).join(" · ")}
                </p>
                {admin && (i.state === "open" || (i.how === "marked" && i.state === "skipped")) && (
                  <button type="button" disabled={act.busy} onClick={() => mark(i, i.state === "open" ? "skipped" : null)} className="mt-1 min-h-9 text-sm font-semibold text-drexel-blue underline-offset-4 hover:underline disabled:opacity-50">
                    {i.state === "open" ? "Mark not needed" : "Undo not needed"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {admin && person.kind === "joining" && done < total && (
        <Button
          variant="quiet"
          className="mt-3"
          disabled={act.busy}
          onClick={() => confirm(`Tick the ${total - done} steps left for ${person.name}?\n\nUse this for people who were set up before the portal.`) && act.run(() => api("/checklists/finish", { method: "POST", body: { member_id: person.id } }), onChange)}
        >
          Tick the rest
        </Button>
      )}
    </div>
  );
}

/** On a person's profile: their own checklist, for them and for admins. */
export function MyChecklist({ personId, me }: { personId: number; me: Me }) {
  const data = useLoad(() => api<Loaded>(`/checklists?member_id=${personId}`), String(personId));
  const person = data.data?.people[0];
  if (data.error) return <Notice>{data.error}</Notice>;
  if (!person || !person.items.length) return null;
  const { done, total } = progress(person.items);
  return (
    <section>
      <h3 className="text-xl font-semibold text-drexel-navy">{NAME[person.kind]} <span className="font-normal text-slate-500">{done} of {total}</span></h3>
      <Checklist person={person} me={me} onChange={data.reload} />
    </section>
  );
}

/** Admin page: everyone's progress, and the steps themselves. */
export function Checklists({ me }: { me: Me }) {
  const [kind, setKind] = useState<ChecklistKind>("joining");
  const data = useLoad(() => api<Loaded>(`/checklists?kind=${kind}`), kind);
  const [open, setOpen] = useState<number | null>(null);
  const [showDone, setShowDone] = useState(false);
  const people = (data.data?.people ?? []).filter((p) => p.kind === kind && (kind === "leaving" || p.active));
  const left = (p: PersonChecklist) => p.items.filter((i) => i.state === "open").length;
  const busy = people.filter((p) => left(p) > 0).sort((a, b) => progress(a.items).done / (a.items.length || 1) - progress(b.items).done / (b.items.length || 1));
  const finished = people.filter((p) => left(p) === 0);
  const row = (p: PersonChecklist) => {
    const { done, total } = progress(p.items);
    const next = p.items.find((i) => i.state === "open");
    return (
      <li key={p.id} className="rounded-2xl bg-white/80 ring-1 ring-slate-200">
        <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)} className="flex w-full items-center gap-4 p-4 text-left">
          <Avatar name={p.name} department={p.department} photo={photoUrl(p)} done={total ? done / total : 1} size={54} />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-drexel-navy">{p.name}</span>
            <span className="block text-sm text-slate-600">{[p.title, p.kind === "leaving" ? (p.offboarded_at ? `left ${day(p.offboarded_at.slice(0, 10))}` : "Active · prepare handover") : null].filter(Boolean).join(", ")}</span>
            {next && <span className="mt-0.5 block text-sm text-slate-700">Next: {next.title}</span>}
          </span>
          <span className="shrink-0 text-right font-semibold text-drexel-navy">{done}/{total}</span>
          <Icon name="arrow" className={`size-4 shrink-0 transition-transform ${open === p.id ? "rotate-90" : ""}`} />
        </button>
        {open === p.id && <div className="border-t border-slate-200 px-4 pb-4"><Checklist person={p} me={me} onChange={data.reload} /></div>}
      </li>
    );
  };
  return (
    <div className="space-y-8">
      <Panel title="Checklists">
        <p className="-mt-3 mb-5 max-w-prose text-slate-700">Everyone on the board has a joining checklist. Prepare a leaving checklist before offboarding. After sign-in is removed, admins can continue marking the same checklist. Steps tick themselves when the portal can see they are done, such as a finished profile or access marked removed.</p>
        <div role="tablist" className="mb-6 inline-flex rounded-full bg-white p-1 ring-1 ring-slate-200">
          {(["joining", "leaving"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => (setKind(k), setOpen(null))} className={`min-h-10 rounded-full px-5 font-semibold ${kind === k ? "bg-drexel-navy text-white" : "text-drexel-navy"}`}>
              {k === "joining" ? "Joining" : "Leaving"}
            </button>
          ))}
        </div>
        {data.error && <Notice>{data.error}</Notice>}
        {data.data && !busy.length && <p className="rounded-2xl bg-white p-4">{kind === "joining" ? "Everyone on the board has finished joining." : "No open leaving checklist steps."}</p>}
        <ul className="grid gap-3">{busy.map(row)}</ul>
        {finished.length > 0 && (
          <div className="mt-6">
            <Button variant="quiet" onClick={() => setShowDone((v) => !v)}>{showDone ? "Hide" : "Show"} finished ({finished.length})</Button>
            {showDone && <ul className="mt-3 grid gap-3">{finished.map(row)}</ul>}
          </div>
        )}
      </Panel>
      {data.data?.steps && <Steps kind={kind} steps={data.data.steps.filter((s) => s.kind === kind)} onChange={data.reload} />}
    </div>
  );
}

const AUTOS = ["", "invited", "profile", "training", "office", "system:DragonLink", "system:Microsoft Teams", "system:SharePoint / OneDrive", "system:Shared mailbox (dsogsa@drexel.edu)", "system:Notion", "system:SORC credit card"];

/** Admins change the steps. Removing one keeps past ticks in the record. */
function Steps({ kind, steps, onChange }: { kind: ChecklistKind; steps: Step[]; onChange: () => void }) {
  const act = useAction();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const form = (s: Step | null) => (
    <form
      className="grid gap-3 rounded-2xl bg-white p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        const body = { title: f.title, detail: f.detail || null, owner: f.owner || null, departments: f.departments || null, auto: f.auto || null };
        act.run(() => (s ? api(`/checklists/steps/${s.id}`, { method: "PATCH", body }) : api("/checklists/steps", { method: "POST", body: { ...body, kind } })), () => (setEditing(null), onChange()));
      }}
    >
      <Field label="Step" className="sm:col-span-2"><input name="title" required maxLength={150} defaultValue={s?.title} className={inputCls} /></Field>
      <Field label="More detail (optional)" className="sm:col-span-2"><input name="detail" maxLength={500} defaultValue={s?.detail ?? ""} className={inputCls} /></Field>
      <Field label="Usually done by (optional)"><input name="owner" maxLength={80} defaultValue={s?.owner ?? ""} placeholder="President, Department VP…" className={inputCls} /></Field>
      <Field label="Only for these departments (optional)"><input name="departments" maxLength={300} defaultValue={s?.departments ?? ""} placeholder="Blank means everyone. Finance, Executive" className={inputCls} /></Field>
      <Field label="Ticks itself when" className="sm:col-span-2">
        <select name="auto" defaultValue={s?.auto ?? ""} className={inputCls}>{AUTOS.map((a) => <option key={a} value={a}>{a ? autoLabel(a) : "Never: tick it by hand"}</option>)}</select>
      </Field>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={act.busy}>Save</Button><Button variant="quiet" onClick={() => setEditing(null)}>Cancel</Button></div>
    </form>
  );
  return (
    <Panel title={`${NAME[kind]}: steps`} actions={editing !== "new" ? <Button variant="quiet" className="gap-2" onClick={() => setEditing("new")}><Icon name="plus" />Add a step</Button> : undefined}>
      {act.error && <Notice>{act.error}</Notice>}
      {editing === "new" && <div className="mb-4">{form(null)}</div>}
      <ol className="grid gap-2">
        {steps.map((s, n) => (
          <li key={s.id}>
            {editing === s.id ? form(s) : (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/80 p-3 ring-1 ring-slate-200">
                <span className="w-6 text-right font-semibold text-slate-500">{n + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-drexel-navy">{s.title}</span>
                  <span className="block text-xs text-slate-600">{[s.owner, s.departments && `only ${s.departments.split(",").map((d) => d.trim()).join(", ")}`, s.auto && `ticks itself: ${autoLabel(s.auto)}`].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="flex gap-1">
                  <Button variant="quiet" className="min-h-9 px-3 text-sm" aria-label={`Move ${s.title} up`} disabled={act.busy || n === 0} onClick={() => act.run(() => api(`/checklists/steps/${s.id}`, { method: "PATCH", body: { move: "up" } }), onChange)}>↑</Button>
                  <Button variant="quiet" className="min-h-9 px-3 text-sm" aria-label={`Move ${s.title} down`} disabled={act.busy || n === steps.length - 1} onClick={() => act.run(() => api(`/checklists/steps/${s.id}`, { method: "PATCH", body: { move: "down" } }), onChange)}>↓</Button>
                  <Button variant="quiet" className="min-h-9 px-3 text-sm" onClick={() => setEditing(s.id)}>Edit</Button>
                  <Button variant="quiet" className="min-h-9 px-3 text-sm" disabled={act.busy} onClick={() => confirm(`Remove “${s.title}” from the checklist?\n\nPast ticks stay in the change log.`) && act.run(() => api(`/checklists/steps/${s.id}`, { method: "PATCH", body: { archived: true } }), onChange)}>Remove</Button>
                </span>
              </div>
            )}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
