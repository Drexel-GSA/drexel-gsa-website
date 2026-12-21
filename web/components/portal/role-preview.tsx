"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Button, Field, inputCls, Notice, useModalFocus } from "./ui";
import { positionLabel, type Grant } from "./access-policy-ui";
import { Icon, type IconName } from "./icons";

type Section = { id: string; label: string; group: string };
type Permission = { page: string; label: string; visible: boolean; featureOff: boolean; grant: Grant };
type PreviewData = {
  position: string; role: "admin" | "officer"; department: string | null;
  departments: string[]; roles: string[]; policyEnabled: boolean; enforcementEnabled: boolean;
  current: Permission[]; enforced: Permission[]; currentSections: Section[]; enforcedSections: Section[];
};

const positions = ["president", "evp", "vp", "chair", "member", "volunteer", "advisor"];
const scopes = { none: "No records", own: "Own records", department: "Own department", all: "All departments" };

export function RolePreview({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const positionInput = useRef<HTMLSelectElement>(null);
  const [position, setPosition] = useState("chair");
  const [department, setDepartment] = useState("");
  const [role, setRole] = useState<"admin" | "officer">("officer");
  const [mode, setMode] = useState<"current" | "enforced">("current");
  const [selected, setSelected] = useState("home");
  const [data, setData] = useState<PreviewData | null>(null);
  const [departments, setDepartments] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const executive = position === "president" || position === "evp";
  const accountRole = executive ? "admin" : role;
  useModalFocus(dialog);
  useEffect(() => { positionInput.current?.focus(); }, []);
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ position, role: accountRole });
    if (department) params.set("department", department);
    api<PreviewData>("/access-control/preview?" + params).then(result => {
      if (!live) return;
      setData(result); setDepartments(result.departments); setError("");
    }).catch((err: unknown) => {
      if (!live) return;
      setData(null); setError(err instanceof Error ? err.message : "Preview could not be loaded.");
    });
    return () => { live = false; };
  }, [position, department, accountRole, retry]);

  // Never display prior role results while a new template is loading.
  const ready = data?.position === position && data.role === accountRole && (data.department ?? "") === department ? data : null;
  const rows = ready ? ready[mode] : [];
  const sections = ready ? ready[mode === "enforced" ? "enforcedSections" : "currentSections"] : [];
  const selectedId = sections.some(s => s.id === selected) ? selected : "home";
  const groups = Array.from(new Set(sections.map(s => s.group)));
  const selectedLabel = sections.find(s => s.id === selectedId)?.label ?? "Home";
  const rulesActive = mode === "enforced" || !!ready?.policyEnabled;
  const modulePages: Record<string, string[]> = {
    requests:["inventory"], team: ["advanced-invites"], calendar: ["advanced-calendar", "advanced-calendar-control"],
    departments: ["advanced-departments", "advanced-awards"], finance: ["advanced-finance"],
    training: ["advanced-training"], manage: ["advanced-checklists", "advanced-advisors", "advanced-office", "requests", "reports"],
    "access-control": ["advanced-tools"], library: ["advanced-library"], votes: ["advanced-motions"],
  };
  const details = rows.filter(r => r.page === selectedId || modulePages[selectedId]?.includes(r.page));
  const close = onClose;
  return <dialog ref={dialog} className="portal-sheet text-drexel-navy" aria-labelledby="role-preview-title" aria-describedby="role-preview-description" onCancel={event=>{event.preventDefault(); close();}}>
    <div className="space-y-5 p-5 sm:p-7">
      <header className="flex items-start justify-between gap-3">
        <div><h2 id="role-preview-title" className="text-2xl font-semibold sm:text-3xl">Preview a role</h2>
          <p id="role-preview-description" className="mt-2 text-sm text-slate-700">Explore the menu and permission templates for each board position. This is a read-only simulation, not a different sign-in.</p>
        </div>
        <button type="button" onClick={close} className="grid size-11 shrink-0 place-items-center rounded-full border border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-drexel-blue" aria-label="Close role preview"><Icon name="close"/></button>
      </header>
      <div className="rounded-xl bg-[#fff4cf] p-4 text-sm text-slate-900"><strong>Preview only.</strong> No member data, actual member exceptions or live actions are included. Individual access, feature flags and API record restrictions may further limit a person&apos;s access. Your own permissions do not change.</div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-semibold">Board position
          <select ref={positionInput} className={inputCls} value={position} onChange={e => {setPosition(e.target.value); setData(null); setError("");}}>
            {positions.map(p => <option value={p} key={p}>{positionLabel(p)}</option>)}
          </select>
        </label>
        <Field label="Department"><select className={inputCls} value={department} onChange={e => {setDepartment(e.target.value); setData(null); setError("");}}>
          <option value="">No department selected</option>{departments.map(d => <option key={d} value={d}>{d}</option>)}
        </select></Field>
        <Field label="Account type"><select className={inputCls} value={accountRole} disabled={executive} onChange={e => {setRole(e.target.value as "admin" | "officer"); setData(null); setError("");}}>
          <option value="officer">Officer</option><option value="admin">Admin</option>
        </select>{executive && <span className="mt-1 block text-xs text-slate-600">Executive roles require admin accounts.</span>}</Field>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">Which rules to preview?</legend>
        {[["current","Current settings"],["enforced","With role policy enforced"]].map(([value,label])=>
          <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"><input name="role-preview-mode" type="radio" checked={mode === value} onChange={() => setMode(value as "current" | "enforced")} className="accent-drexel-navy"/>{label}</label>
        )}
      </fieldset>
      {error ? <div className="space-y-2"><Notice>{error}</Notice><Button variant="quiet" onClick={()=>{setError("");setRetry(i=>i+1);}}>Retry preview</Button></div> : !ready ? <p role="status" className="py-6 text-center text-sm text-slate-700">Loading role preview…</p> : <>
        <p role="status" className="text-sm text-slate-700">{positionLabel(position)} · {department || "No department"} · {rulesActive ? "Role rules applied" : "Legacy page visibility"} · {sections.length} menu items</p>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <section aria-label="Simulated portal menu" className="rounded-2xl bg-drexel-navy-dark p-3 text-white">
            <h3 className="px-3 py-2 text-base font-semibold">Menu preview</h3>
            {groups.map(g=><div key={g} className="mt-3">
              <p className="px-3 pb-1 text-xs font-semibold text-slate-300">{g}</p>
              <ul className="space-y-1">{sections.filter(s=>s.group===g).map(s=><li key={s.id}>
                <button type="button" aria-pressed={s.id===selectedId} className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-drexel-gold ${s.id===selectedId ? "bg-white text-drexel-navy" : "text-white hover:bg-white/15"}`} onClick={()=>setSelected(s.id)}>
                  <Icon name={s.id as IconName} className="size-5"/>{s.label}
                </button>
              </li>)}</ul>
            </div>)}
          </section>
          <section aria-labelledby="role-preview-section-title" className="rounded-2xl border border-slate-300 p-4">
            <h3 id="role-preview-section-title" className="text-xl font-semibold">{selectedLabel}</h3>
            {selectedId==="home" ? <p className="mt-3 text-sm text-slate-700">Home is always visible when a board member can sign in. A live dashboard and notifications are intentionally not shown.</p> : <ul className="mt-3 space-y-3">{details.map(r=><li key={r.page} className="space-y-1 border-b border-slate-200 pb-3 last:border-0">
              <p className="font-semibold">{r.label}</p><p className="text-sm">{r.visible ? "Page visible" : r.featureOff ? "Feature disabled" : "Not available"}</p>
              {r.visible && <p className="text-sm text-slate-700">{rulesActive ? `${r.grant.actions.join(", ") || "No actions"} · ${scopes[r.grant.scope]}` : "Legacy page visibility; actions and records are controlled by existing API checks."}</p>}
            </li>)}</ul>}
            <p className="mt-3 text-xs text-slate-600">Menu visibility is not a guarantee of record or action access.</p>
          </section>
        </div>
        <details className="rounded-xl border border-slate-300 p-4"><summary className="min-h-11 cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-drexel-blue">View all module permissions</summary>
          <ul className="space-y-3 pt-3">{rows.map(r=><li key={r.page} className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-3 text-sm">
            <span className="font-semibold">{r.label}</span><span>{r.visible ? rulesActive ? `${r.grant.actions.join(", ")} · ${scopes[r.grant.scope]}` : "Visible (legacy)" : r.featureOff ? "Feature disabled" : "Not available"}</span>
          </li>)}</ul>
        </details>
      </>}
      <footer className="flex justify-end"><Button onClick={close}>Back to my account</Button></footer>
    </div>
  </dialog>;
}
