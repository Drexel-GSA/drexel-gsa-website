"use client";

import { useState } from "react";
import { api } from "./api";
import { PREVIEW_KEY } from "./finance";
import { TOOL_LEVELS, type ToolLevel } from "./finance-rules";
import { hue } from "./look";
import { Button, Notice, Panel, td, th, useAction, useLoad } from "./ui";

type ToolData = {
  key: string;
  label: string;
  text: string;
  fallback: ToolLevel;
  levels: Record<ToolLevel, string>;
  departments: { department: string; level: ToolLevel | null; people: number }[];
  people: { id: number; name: string; role: string; department: string | null; title: string | null; own: ToolLevel | null; level: ToolLevel }[];
};

/** Opens the tool, either as yourself or as someone in one department would see it. */
function open(tool: string, department?: string) {
  if (department) sessionStorage.setItem(PREVIEW_KEY, department);
  window.location.hash = tool === "finance" ? "finance/fiscal" : tool;
}

const label = (l: ToolLevel) => TOOL_LEVELS.find((x) => x.key === l)!.label;

/** Admins give each tool to departments at a level, and raise or lower it for one person (a delegate, say). */
export function Tools() {
  const d = useLoad(() => api<{ tools: ToolData[] }>("/tools"));
  const act = useAction();
  const [q, setQ] = useState("");
  const put = (body: Record<string, unknown>) => act.run(() => api("/tools", { method: "PUT", body }), d.reload);

  return (
    <div className="space-y-6">
      <p className="max-w-prose text-lg text-slate-700">Tools are the parts of the portal a department runs, such as Finance. Give each department a level, then change it for one person when someone is delegated. Admins can always use every tool. Each change is recorded in the activity log. These legacy tool levels cannot bypass portal permissions.</p>
      {d.error && <Notice>{d.error}</Notice>}
      {act.error && <Notice>{act.error}</Notice>}
      {d.data?.tools.map((t) => {
        const people = t.people.filter((p) => !q || `${p.name} ${p.department ?? ""} ${p.title ?? ""}`.toLowerCase().includes(q.toLowerCase()));
        return (
          <div key={t.key} className="space-y-6">
            <Panel title={`${t.label}: departments`} actions={<Button onClick={() => open(t.key === "awards" ? "departments/academic-affairs/funding" : t.key)}>Open {t.label}</Button>}>
              <p className="-mt-2 mb-4 max-w-prose text-slate-700">{t.text}{t.key === "finance" ? <> Use &ldquo;See their view&rdquo; to open {t.label} exactly as someone in that department sees it.</> : null}</p>
              <ul className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {TOOL_LEVELS.map((l) => (
                  <li key={l.key} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200"><p className="font-semibold text-drexel-navy">{l.label}</p><p className="text-sm text-slate-600">{t.levels[l.key]}</p></li>
                ))}
              </ul>
              <ul className="divide-y divide-slate-200 rounded-3xl bg-white ring-1 ring-slate-200">
                {t.departments.map((x) => (
                  <li key={x.department} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <span aria-hidden="true" className="size-3 rounded-full" style={{ background: hue(x.department).deep }} />
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="font-semibold text-drexel-navy">{x.department}</p>
                      <p className="text-sm text-slate-600">{x.people} {x.people === 1 ? "person" : "people"}{x.level ? "" : ` · default: ${label(t.fallback).toLowerCase()}`}</p>
                    </div>
                    {t.key === "finance" && <Button variant="quiet" className="min-h-10 px-4 text-sm" onClick={() => open(t.key, x.department)}>See their view</Button>}
                    <div role="radiogroup" aria-label={`${x.department}: ${t.label} level`} className="flex flex-wrap rounded-full bg-[#e9eff6] p-1">
                      {TOOL_LEVELS.map((l) => {
                        const on = (x.level ?? t.fallback) === l.key;
                        return (
                          <button key={l.key} type="button" role="radio" aria-checked={on} disabled={act.busy} onClick={() => !on && put({ tool: t.key, department: x.department, level: l.key })} className={`min-h-10 rounded-full px-4 text-sm font-semibold transition ${on ? "bg-drexel-navy text-white shadow" : "text-drexel-navy hover:bg-white/70"}`}>
                            {l.label}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title={`${t.label}: people`} actions={<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person" aria-label="Find a person" className="min-h-11 rounded-full border border-slate-300 bg-white px-4" />}>
              <p className="-mt-2 mb-4 max-w-prose text-slate-700">A level of their own takes the place of their department&apos;s: for example a chair the VP delegates spending requests to, or Manage for a Finance deputy.</p>
              <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
                <table className="w-full border-collapse">
                  <thead><tr><th className={th}>Person</th><th className={th}>Level now</th><th className={th}>Their own level</th></tr></thead>
                  <tbody>
                    {people.map((p) => (
                      <tr key={p.id}>
                        <td className={td}><strong>{p.name}</strong><br /><span className="text-sm text-slate-600">{[p.title, p.department].filter(Boolean).join(", ") || "No department"}</span></td>
                        <td className={td}>{p.role === "admin" ? "Manage (admin)" : label(p.level)}</td>
                        <td className={td}>
                          {p.role === "admin" ? (
                            <span className="text-slate-500">—</span>
                          ) : (
                            <select aria-label={`${p.name}'s own ${t.label} level`} value={p.own ?? ""} disabled={act.busy} onChange={(e) => put({ tool: t.key, member_id: p.id, level: e.target.value || null })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3">
                              <option value="">Same as their department</option>
                              {TOOL_LEVELS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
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
      })}
    </div>
  );
}
