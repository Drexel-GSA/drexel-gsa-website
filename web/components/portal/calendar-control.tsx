"use client";

import { useState } from "react";
import { api } from "./api";
import { LEVELS, type Level } from "./calendar-rules";
import { hue } from "./look";
import { Button, Notice, Panel, td, th, useAction, useLoad } from "./ui";

type Sync = { from_notion: number; to_notion: number; added: number; deleted: number; conflicts: number; problems: string[]; at: string };
type NotionStatus = { connected: boolean; last: Sync | null; error: string | null };

type Data = {
  departments: { department: string; level: Level | null; people: number }[];
  people: { id: number; name: string; role: string; department: string | null; title: string | null; own: Level | null; level: Level }[];
};

const label = (l: Level) => LEVELS.find((x) => x.key === l)!.label;

/** Admins decide how much of the calendar each department, and any one person, can change. */
export function CalendarControl() {
  const d = useLoad(() => api<Data>("/calendar/levels"));
  const act = useAction();
  const [q, setQ] = useState("");
  const put = (body: Record<string, unknown>) => act.run(() => api("/calendar/levels", { method: "PUT", body }), d.reload);
  const people = (d.data?.people ?? []).filter((p) => !q || `${p.name} ${p.department ?? ""} ${p.title ?? ""}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-6">
      <p className="max-w-prose text-lg text-slate-700">
        Everyone on the board can see the whole calendar. These levels decide who can add, change and delete dates. Admins can always change everything. Each change is recorded in the activity log.
      </p>
      <ul className="grid gap-3 sm:grid-cols-3">
        {LEVELS.map((l) => (
          <li key={l.key} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200"><p className="font-semibold text-drexel-navy">{l.label}</p><p className="text-sm text-slate-600">{l.text}</p></li>
        ))}
      </ul>
      {d.error && <Notice>{d.error}</Notice>}
      {act.error && <Notice>{act.error}</Notice>}

      <NotionPanel />

      <Panel title="Departments">
        <ul className="divide-y divide-slate-200 rounded-3xl bg-white ring-1 ring-slate-200">
          {d.data?.departments.map((x) => (
            <li key={x.department} className="flex flex-wrap items-center gap-3 px-5 py-4">
              <span aria-hidden="true" className="size-3 rounded-full" style={{ background: hue(x.department).deep }} />
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-semibold text-drexel-navy">{x.department}</p>
                <p className="text-sm text-slate-600">{x.people} {x.people === 1 ? "person" : "people"}{x.level ? "" : " · default: own department"}</p>
              </div>
              <div role="radiogroup" aria-label={`${x.department} calendar level`} className="flex flex-wrap rounded-full bg-[#e9eff6] p-1">
                {LEVELS.map((l) => {
                  const on = (x.level ?? "own") === l.key;
                  return (
                    <button key={l.key} type="button" role="radio" aria-checked={on} disabled={act.busy} onClick={() => !on && put({ department: x.department, level: l.key })} className={`min-h-10 rounded-full px-4 text-sm font-semibold transition ${on ? "bg-drexel-navy text-white shadow" : "text-drexel-navy hover:bg-white/70"}`}>
                      {l.label}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="People" actions={<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person" aria-label="Find a person" className="min-h-11 rounded-full border border-slate-300 bg-white px-4" />}>
        <p className="-mt-2 mb-4 max-w-prose text-slate-700">Give one person a level of their own, for example a chair who plans for the whole board. It takes the place of their department&apos;s level.</p>
        <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
          <table className="w-full border-collapse">
            <thead><tr><th className={th}>Person</th><th className={th}>Can change</th><th className={th}>Their own level</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td className={td}><strong>{p.name}</strong><br /><span className="text-sm text-slate-600">{[p.title, p.department].filter(Boolean).join(", ") || "No department"}</span></td>
                  <td className={td}>{p.role === "admin" ? "All dates (admin)" : label(p.level)}</td>
                  <td className={td}>
                    {p.role === "admin" ? (
                      <span className="text-slate-500">—</span>
                    ) : (
                      <select aria-label={`${p.name}'s own calendar level`} value={p.own ?? ""} disabled={act.busy} onChange={(e) => put({ member_id: p.id, level: e.target.value || null })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3">
                        <option value="">Same as their department</option>
                        {LEVELS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

/** The two-way link with the Board calendar database in Notion. */
function NotionPanel() {
  const st = useLoad(() => api<NotionStatus>("/calendar/notion"));
  const act = useAction();
  const last = st.data?.last;
  const when = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  return (
    <Panel title="Notion calendar" actions={st.data?.connected ? <Button disabled={act.busy} onClick={() => act.run(() => api("/calendar/notion?now=1", { method: "POST" }), st.reload)}>{act.busy ? "Syncing…" : "Sync now"}</Button> : undefined}>
      {!st.data && !st.error && <p role="status" className="text-slate-600">Checking…</p>}
      {st.error && <Notice>{st.error}</Notice>}
      {st.data && !st.data.connected && (
        <p className="max-w-prose text-slate-700">Not linked yet. The portal needs the Board calendar&apos;s data source id and a Notion connection that can read, insert and update content.</p>
      )}
      {st.data?.connected && (
        <div className="max-w-prose space-y-3 text-slate-700">
          <p>Dates are kept in step with the <strong>Board calendar</strong> database on the GSA Calendar page in Notion, both ways. Changes made in the portal go to Notion straight away; changes made in Notion come back when someone opens the calendar, or when you sync. If different details were changed in each place, both are kept; if the same detail was changed in both, the newest change wins.</p>
          <p className="rounded-2xl bg-amber-50 px-4 py-3 text-amber-950">Calendar levels apply in the portal only. Anyone who can edit the Notion database can change any date there, so share that page with the board only.</p>
          {last ? (
            <p>Last synced {when(last.at)}: {last.from_notion} from Notion, {last.to_notion} to Notion, {last.added} added, {last.deleted} deleted{last.conflicts ? `, ${last.conflicts} changed in both places (newest kept)` : ""}.</p>
          ) : (
            <p>Not synced yet.</p>
          )}
          {last?.problems.length ? <ul className="list-disc space-y-1 pl-5 text-red-900">{last.problems.map((p) => <li key={p}>{p}</li>)}</ul> : null}
          {st.data.error && <Notice>Last problem: {st.data.error}</Notice>}
          {act.error && <Notice>{act.error}</Notice>}
        </div>
      )}
    </Panel>
  );
}
