"use client";

import { useState } from "react";
import { when } from "./api";
import { Button, Field, inputCls, Panel, td, th } from "./ui";

export type PolicyAction = "view" | "create" | "edit" | "manage" | "approve";
export type PolicyScope = "none" | "own" | "department" | "all";
export type Grant = { actions: PolicyAction[]; scope: PolicyScope };
export type Subject = "role" | "department" | "member";
export type Rule = Grant & { subject_type: Subject; subject_key: string; page: string; expires_at?: string | null };
export type PolicyMember = {
  id: number; name: string; email: string; role: string; active: boolean; superAdmin: boolean;
  department: string | null; position: string; assignedPosition: string | null; grants: Record<string, Grant>; editable: string[];
};
export type PolicyData = {
  preflight:null|{id:number;name:string;position:string;lost:string[];retained:number;scopeLimited:string[]}[];
  enabled: boolean; superAdmin: boolean; roles: string[]; actions: PolicyAction[]; scopes: PolicyScope[];
  pages: Record<string, string>; departments: string[]; members: PolicyMember[]; rules: Rule[];
  defaults: Record<string, Record<string, Grant>>;
  audit: { id: number; actor_email: string; action: string; detail: string | null; at?: string; created_at?: string; entity?: string; entity_id?: number | null }[];
};
export type SavePolicy = (body: unknown) => void;

const ACTION_LABELS: Record<PolicyAction, string> = { view: "View", create: "Create", edit: "Edit", manage: "Manage", approve: "Approve" };
const SCOPE_LABELS: Record<PolicyScope, string> = { none: "No access", own: "Own records", department: "Own department", all: "All departments" };
const POSITION_LABELS: Record<string, string> = {
  president: "President", evp: "Executive Vice President", vp: "Vice President", chair: "Chair", member: "Board member", volunteer: "Volunteer / committee", advisor: "Advisor", super_admin: "Super admin",
};
export const positionLabel = (value: string) => POSITION_LABELS[value] ?? value;
const emptyGrant: Grant = { actions: [], scope: "none" };
const activeRule = (rule: Rule | undefined) => !!rule && (!rule.expires_at || Date.parse(rule.expires_at) > Date.now());
const normalizeDepartment = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
function ruleFor(data: PolicyData, type: Subject, subject: string, page: string) {
  return data.rules.find(r => r.subject_type === type && r.subject_key === subject && r.page === page);
}
function roleGrant(data: PolicyData, role: string, page: string): Grant {
  const rule = ruleFor(data, "role", role, page);
  return activeRule(rule) ? rule! : data.defaults?.[role]?.[page] ?? emptyGrant;
}
function grantText(grant: Grant | undefined) {
  if (!grant || grant.scope === "none" || !grant.actions.length) return "No access";
  return `${grant.actions.map(a => ACTION_LABELS[a] ?? a).join(" · ")} — ${SCOPE_LABELS[grant.scope] ?? grant.scope}`;
}
function isoToLocal(value: string | null | undefined) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function RuleEditor({ data, subjectType, subject, page, rule, inherited, editable, busy, save }:
  { data: PolicyData; subjectType: Subject; subject: string; page: string; rule?: Rule; inherited: Grant; editable: boolean; busy: boolean; save: SavePolicy }) {
  const initial = activeRule(rule) ? rule! : inherited;
  const [actions, setActions] = useState<PolicyAction[]>(initial.actions);
  const [scope, setScope] = useState<PolicyScope>(initial.scope);
  const [expiry, setExpiry] = useState(isoToLocal(rule?.expires_at));
  const [openedAt] = useState(() => Date.now());
  const validExpiry = !expiry || Date.parse(expiry) > openedAt;
  const changeAction = (action: PolicyAction, checked: boolean) => {
    let next = checked ? Array.from(new Set([...actions, action, "view" as const])) : actions.filter(a => a !== action);
    if (action === "view" && !checked) next = [];
    setActions(next);
    if (!next.length) setScope("none");
    else if (scope === "none") setScope("own");
  };
  const changeScope = (next: PolicyScope) => {
    setScope(next);
    if (next === "none") setActions([]);
    else if (!actions.length) setActions(["view"]);
  };
  const submit = () => {
    if (!editable || !validExpiry || (expiry && Date.parse(expiry) <= Date.now())) return;
    save({ kind: "rule", subject_type: subjectType, subject_key: subject, page, actions, scope, expires_at: subjectType === "member" && expiry ? new Date(expiry).toISOString() : null });
  };
  return <div className="space-y-4 rounded-2xl border border-slate-300 bg-white p-4 sm:p-5">
    <div><h3 className="font-semibold text-drexel-navy">{data.pages[page] ?? page}</h3><p className="mt-1 text-sm text-slate-600">{rule ? activeRule(rule) ? "Custom rule" : "Expired custom rule (not applied)" : "Inherited rule"} · {grantText(initial)}</p></div>
    <fieldset disabled={!editable || busy} className="space-y-4 disabled:opacity-70">
      <div><p className="mb-2 text-sm font-semibold text-drexel-navy">Allowed actions</p><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{data.actions.map(action => <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm" key={action}><input type="checkbox" className="size-4 accent-drexel-navy" checked={actions.includes(action)} onChange={e => changeAction(action, e.target.checked)} /> {ACTION_LABELS[action]}</label>)}</div></div>
      <p className="text-xs text-slate-600">Approve is separate from manage. Any selected action needs view access.</p>
      <Field label="Record scope"><select className={inputCls} value={scope} onChange={e => changeScope(e.target.value as PolicyScope)}>{data.scopes.map(s => <option key={s} value={s}>{SCOPE_LABELS[s]}</option>)}</select></Field>
      {subjectType === "member" && <Field label="Expires (optional, your local time)"><input type="datetime-local" className={inputCls} value={expiry} onChange={e => setExpiry(e.target.value)} />{!validExpiry && <span className="text-xs text-red-800">Choose a future expiration or clear the field.</span>}</Field>}
    </fieldset>
    {editable ? <div className="flex flex-wrap gap-2"><Button disabled={busy || !validExpiry} onClick={submit}>Save custom rule</Button>{rule && <Button variant="quiet" disabled={busy} onClick={() => save({ kind: "remove_rule", subject_type: subjectType, subject_key: subject, page })}>Reset to inherited</Button>}</div> : <p className="text-sm text-slate-600">You can view this rule but cannot change it.</p>}
  </div>;
}

function PermissionTable({ data, selectedPage, selectPage, grantFor, hasRule, markRule }: { data: PolicyData; selectedPage: string; selectPage: (page: string) => void; grantFor: (page: string) => Grant | undefined; hasRule: (page: string) => Rule | undefined; markRule?: boolean }) {
  return <div className="overflow-x-auto"><table className="w-full border-collapse text-left">
    <thead><tr><th scope="col" className={th}>Feature / page</th><th scope="col" className={th}>Permission preview</th><th scope="col" className={th}>Rule</th></tr></thead>
    <tbody>{Object.entries(data.pages).map(([key, label]) => {const rule = hasRule(key); return <tr key={key} className={selectedPage === key ? "bg-[#e6eef7]" : ""}><td className={td}><button type="button" aria-pressed={selectedPage === key} className="min-h-11 text-left font-semibold text-drexel-blue underline underline-offset-2" onClick={() => selectPage(key)}>{label}</button></td><td className={td}>{grantText(grantFor(key))}</td><td className={td}>{rule ? activeRule(rule) ? `Custom${rule.expires_at ? ` · Until ${when(rule.expires_at)}` : ""}` : "Expired" : markRule ? "Inherited" : "Default"}</td></tr>;})}</tbody>
  </table></div>;
}

export function RoleDepartmentPermissions({ data, kind, busy, save }: { data: PolicyData; kind: "role" | "department"; busy: boolean; save: SavePolicy }) {
  const [roleChoice, setRole] = useState("");
  const [deptChoice, setDept] = useState("");
  const [pageChoice, setPage] = useState("");
  const role = data.roles.includes(roleChoice) ? roleChoice : data.roles[0];
  const departments = data.departments.filter(d => !!normalizeDepartment(d) && !d.includes("|"));
  const department = departments.includes(deptChoice) ? deptChoice : departments[0];
  const page = data.pages[pageChoice] ? pageChoice : Object.keys(data.pages)[0];
  const subject = kind === "role" ? role : `${normalizeDepartment(department ?? "")}|${role}`;
  const rule = ruleFor(data, kind, subject, page);
  const base = (p: string) => kind === "role" ? data.defaults?.[role]?.[p] ?? emptyGrant : roleGrant(data, role, p);
  const grant = (p: string) => { const r = ruleFor(data, kind, subject, p); return activeRule(r) ? r! : base(p); };
  return <Panel title={kind === "role" ? "Role permissions" : "Department permissions"}>
    <p className="mb-4 text-sm text-slate-600">{kind === "role" ? "Set organizational defaults by board position. These are distinct from the technical admin role." : "Customize a position’s access for a specific department. Department rules override role defaults."} {data.enabled ? "Rules are active." : "Rules are saved in preview until the super admin enables enforcement."}</p>
    {!data.superAdmin && <p className="mb-4 text-sm text-slate-600">Only super admins can modify role and department templates.</p>}
    <div className="mb-5 grid gap-3 sm:grid-cols-2">
      {kind === "department" && <Field label="Department"><select className={inputCls} value={department ?? ""} onChange={e => setDept(e.target.value)}>{departments.map(d => <option key={d} value={d}>{d}</option>)}</select></Field>}
      <Field label="Position"><select className={inputCls} value={role ?? ""} onChange={e => setRole(e.target.value)}>{data.roles.map(r => <option key={r} value={r}>{positionLabel(r)}</option>)}</select></Field>
      <Field label="Feature to edit"><select className={inputCls} value={page ?? ""} onChange={e => setPage(e.target.value)}>{Object.entries(data.pages).map(([p,l]) => <option key={p} value={p}>{l}</option>)}</select></Field>
    </div>
    {role && page && (kind === "role" || department) ? <div className="space-y-5"><RuleEditor key={JSON.stringify([kind, subject, page, rule, base(page)])} data={data} subjectType={kind} subject={subject} page={page} rule={rule} inherited={base(page)} editable={data.superAdmin} busy={busy} save={save}/><PermissionTable data={data} selectedPage={page} selectPage={setPage} grantFor={grant} hasRule={p => ruleFor(data, kind, subject, p)} markRule={kind === "department"}/></div> : <p className="text-sm text-slate-600">No matching department or position is available.</p>}
  </Panel>;
}

export function MemberPolicy({ data, person, busy, save }: { data: PolicyData; person: PolicyMember; busy: boolean; save: SavePolicy }) {
  const [position, setPosition] = useState(person.assignedPosition ?? "");
  const [pageChoice, setPage] = useState("");
  const page = data.pages[pageChoice] ? pageChoice : Object.keys(data.pages)[0];
  const subject = String(person.id);
  const rule = ruleFor(data, "member", subject, page);
  const deptRule = person.department ? ruleFor(data, "department", `${normalizeDepartment(person.department)}|${person.position}`, page) : undefined;
  const inherited = activeRule(deptRule) ? deptRule! : roleGrant(data, person.position, page);
  return <Panel title="Position and exceptions">
    <p className="text-sm text-slate-600">{person.department ?? "No department assigned"} · {positionLabel(person.position)} · {person.assignedPosition ? "Explicit position" : "Position inferred from board title"}</p>
    <p className="my-3 text-sm text-slate-600">Effective permissions below are {data.enabled ? "enforced on requests" : "a preview of the role and department policy"}. Existing feature switches, page denials and API-specific restrictions still apply. Some pages require all-department scope until narrower record filtering is supported.</p>
    {person.superAdmin ? <p className="mb-4 font-semibold text-drexel-navy">Protected bootstrap super admin. Organizational permission rules cannot restrict or grant this account.</p> : <div className="mb-5 flex flex-wrap items-end gap-2"><Field className="min-w-48 flex-1" label="Organizational position"><select disabled={!data.superAdmin || !person.active || busy} className={inputCls} value={position} onChange={e => setPosition(e.target.value)}><option value="">Infer from board title</option>{data.roles.map(r => <option key={r} value={r}>{positionLabel(r)}</option>)}</select></Field><Button disabled={!data.superAdmin || !person.active || busy || position === (person.assignedPosition ?? "")} onClick={() => save({ kind: "position", member_id: person.id, position: position || null })}>Save position</Button></div>}
    {!person.superAdmin && page && <div className="space-y-4"><Field label="Feature to edit"><select className={inputCls} value={page} onChange={e => setPage(e.target.value)}>{Object.entries(data.pages).map(([p,l]) => <option key={p} value={p}>{l}</option>)}</select></Field><RuleEditor key={JSON.stringify([subject,page,rule,inherited])} data={data} subjectType="member" subject={subject} page={page} rule={rule} inherited={inherited} editable={person.active && person.editable.includes(page)} busy={busy} save={save}/></div>}
    <div className="mt-5"><PermissionTable data={data} selectedPage={page} selectPage={setPage} grantFor={p=>person.grants[p]} hasRule={p=>ruleFor(data,"member",subject,p)} markRule/></div>
  </Panel>;
}

export function PolicyAudit({ data, reload }: { data: PolicyData; reload: () => void }) {
  return <Panel title="Access-control audit log" actions={<Button variant="quiet" onClick={reload}>Refresh</Button>}>
    <p className="mb-4 text-sm text-slate-600">Recent permission and feature changes visible to your admin account.</p>
    {!data.audit?.length ? <p className="text-sm text-slate-600">No visible access-control changes yet.</p> : <div className="overflow-x-auto"><table className="w-full border-collapse"><thead><tr><th className={th} scope="col">Time</th><th className={th} scope="col">Changed by</th><th className={th} scope="col">Action</th><th className={th} scope="col">Details</th></tr></thead><tbody>{data.audit.map(e => <tr key={e.id}><td className={td}>{when(e.at ?? e.created_at)}</td><td className={td}>{e.actor_email}</td><td className={`${td} capitalize`}>{e.action.replace(/_/g," ")}</td><td className={td}>{e.entity_id ? <span className="mr-1 text-slate-600">{e.entity} #{e.entity_id}.</span> : null}<span className="break-all text-sm">{e.detail ?? "—"}</span></td></tr>)}</tbody></table></div>}
  </Panel>;
}
