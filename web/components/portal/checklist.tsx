"use client";

import { useState } from "react";
import { api, when, type Me, type Member } from "./api";
import { Notice, Panel, useAction, useLoad } from "./ui";

type Step = { key: string; title: string; detail: string; by: "self" | "admin"; done_at: string | null; done_by: string | null };
type Data = { person: { id: number; name: string }; kind: "onboard" | "handover"; steps: Step[] };

/** A person's onboarding or handover steps. People tick their own; admins tick the access steps. */
export function Checklist({ me, memberId, kind, title }: { me: Me; memberId: number; kind: "onboard" | "handover"; title?: string }) {
  const { data, error, reload } = useLoad(() => api<Data>(`/checklists/${memberId}?kind=${kind}`), `${memberId}:${kind}`);
  const act = useAction();
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p role="status">Loading…</p>;
  const done = data.steps.filter((s) => s.done_at).length;
  const admin = me.role === "admin";
  return (
    <Panel title={title ?? `${kind === "onboard" ? "Onboarding" : "Handover"}: ${data.person.name}`} actions={<span className="font-semibold text-slate-700">{done}/{data.steps.length} done</span>}>
      <div className="mb-4 h-2.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${(done / data.steps.length) * 100}%` }} /></div>
      {act.error && <Notice>{act.error}</Notice>}
      <ul className="space-y-2">
        {data.steps.map((s) => {
          const allowed = admin || (s.by === "self" && me.id === memberId);
          return (
            <li key={s.key} className="flex items-start gap-3 rounded-2xl bg-white px-4 py-3">
              <input id={`c-${s.key}`} type="checkbox" className="mt-1 size-5" checked={!!s.done_at} disabled={!allowed || act.busy} onChange={(e) => act.run(() => api(`/checklists/${memberId}`, { method: "POST", body: { kind, key: s.key, done: e.target.checked } }), reload)} />
              <label htmlFor={`c-${s.key}`} className="flex-1">
                <span className={`font-semibold ${s.done_at ? "text-slate-500 line-through" : "text-drexel-navy"}`}>{s.title}</span>
                {s.by === "admin" && <span className="ml-2 text-xs font-semibold text-slate-500 uppercase">Admin</span>}
                <span className="block text-sm text-slate-600">{s.detail}</span>
                {s.done_at && <span className="block text-sm text-emerald-800">Done {when(s.done_at)}{s.done_by ? ` by ${s.done_by}` : ""}</span>}
              </label>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** Admin view: pick a person and a list. */
export function Checklists({ me }: { me: Me }) {
  const people = useLoad(() => api<{ members: Member[] }>("/members").catch(()=>api<{members:Member[]}>("/directory")));
  const [who, setWho] = useState<number | null>(null);
  const [kind, setKind] = useState<"onboard" | "handover">("onboard");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <select aria-label="Person" className="min-h-11 rounded-xl border border-slate-400/70 bg-white px-3" value={who ?? ""} onChange={(e) => setWho(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Choose a person…</option>
          {people.data?.members.filter((m) => kind === "handover" || m.active).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select aria-label="List" className="min-h-11 rounded-xl border border-slate-400/70 bg-white px-3" value={kind} onChange={(e) => setKind(e.target.value as "onboard" | "handover")}>
          <option value="onboard">Onboarding</option>
          <option value="handover">Handover (leaving)</option>
        </select>
      </div>
      {who && <Checklist me={me} memberId={who} kind={kind} />}
    </div>
  );
}
