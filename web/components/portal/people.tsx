"use client";

import { useState } from "react";
import { api, day, when, type AuditEntry, type Grant, type Me, type Member } from "./api";
import { Button, Chip, Field, inputCls, Notice, Panel, td, th, useAction, useLoad } from "./ui";

export function People({ me }: { me: Me }) {
  const roster = useLoad(() => api<{ members: Member[] }>("/members"));
  const [selected, setSelected] = useState<number | null>(null);
  const admin = me.role === "admin";
  const person = roster.data?.members.find((m) => m.id === selected) ?? null;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
      <div className="space-y-6">
        <Panel title="Board roster">
          {roster.error && <Notice>{roster.error}</Notice>}
          {roster.data && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr><th className={th}>Name</th><th className={th}>Department</th><th className={th}>Role</th><th className={th}></th></tr>
                </thead>
                <tbody>
                  {roster.data.members.map((m) => (
                    <tr key={m.id} className={`${m.active ? "" : "text-slate-500"} ${selected === m.id ? "bg-sky-50" : ""}`}>
                      <td className={td}><strong>{m.name}</strong><br /><span className="text-xs">{m.email}</span>{m.title && <span className="block text-xs text-slate-600">{m.title}</span>}</td>
                      <td className={td}>{m.department ?? "—"}</td>
                      <td className={td}>{m.active ? <Chip value={m.role} /> : <Chip value="inactive" label={`left ${day(m.offboarded_at?.slice(0, 10))}`} />}</td>
                      <td className={td}><Button variant="quiet" onClick={() => setSelected(m.id)}>Access</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        {admin && <AddMember onDone={roster.reload} />}
      </div>
      {person && <PersonPanel key={person.id} person={person} me={me} onChange={roster.reload} onClose={() => setSelected(null)} />}
    </div>
  );
}

function AddMember({ onDone }: { onDone: () => void }) {
  const act = useAction();
  return (
    <Panel title="Add someone to the portal">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          act.run(
            () => api("/members", { method: "POST", body: { email: f.get("email"), name: f.get("name"), role: f.get("role"), department: f.get("department") || null, title: f.get("title") || null } }),
            () => (form.reset(), onDone()),
          );
        }}
      >
        <Field label="Drexel email"><input name="email" type="email" required className={inputCls} /></Field>
        <Field label="Name"><input name="name" required maxLength={100} className={inputCls} /></Field>
        <Field label="Department"><input name="department" maxLength={100} className={inputCls} placeholder="Student Life" /></Field>
        <Field label="Position"><input name="title" maxLength={100} className={inputCls} placeholder="VP Student Life" /></Field>
        <Field label="Portal role">
          <select name="role" className={inputCls} defaultValue="officer">
            <option value="officer">Officer</option>
            <option value="admin">Admin (manages people and access)</option>
          </select>
        </Field>
        <div className="flex items-end"><Button type="submit" disabled={act.busy}>Add</Button></div>
        {act.error && <div className="sm:col-span-2"><Notice>{act.error}</Notice></div>}
        <p className="text-xs text-slate-600 sm:col-span-2">They can sign in once their email is also allowed in the Cloudflare Access policy (for example, every @drexel.edu address).</p>
      </form>
    </Panel>
  );
}

function PersonPanel({ person, me, onChange, onClose }: { person: Member; me: Me; onChange: () => void; onClose: () => void }) {
  const grants = useLoad(() => api<{ grants: Grant[]; systems: string[] }>(`/access?member_id=${person.id}`), String(person.id));
  const act = useAction();
  const [checklist, setChecklist] = useState<{ system: string; level: string | null }[] | null>(null);
  const admin = me.role === "admin";

  return (
    <Panel title={person.name} actions={<Button variant="quiet" onClick={onClose}>Close</Button>}>
      <div className="space-y-5">
        {act.error && <Notice>{act.error}</Notice>}
        {checklist && (
          <div className="border-l-4 border-drexel-gold bg-amber-50 p-3 text-sm">
            <p className="font-semibold">{person.name} can no longer sign in to the portal.</p>
            {checklist.length ? (
              <>
                <p className="mt-1">Remove their access in each of these systems, then mark it removed below:</p>
                <ul className="mt-1 list-disc pl-5">{checklist.map((g, i) => <li key={i}>{g.system}{g.level ? ` (${g.level})` : ""}</li>)}</ul>
              </>
            ) : (
              <p className="mt-1">No other access is recorded as open.</p>
            )}
          </div>
        )}

        {admin && person.active ? (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              act.run(() => api(`/members/${person.id}`, { method: "PATCH", body: { name: f.get("name"), department: f.get("department") || null, title: f.get("title") || null, role: f.get("role") } }), onChange);
            }}
          >
            <Field label="Name"><input name="name" defaultValue={person.name} className={inputCls} /></Field>
            <Field label="Department"><input name="department" defaultValue={person.department ?? ""} className={inputCls} /></Field>
            <Field label="Position"><input name="title" defaultValue={person.title ?? ""} className={inputCls} /></Field>
            <Field label="Portal role">
              <select name="role" defaultValue={person.role} className={inputCls}>
                <option value="officer">Officer</option>
                <option value="admin">Admin</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <Button type="submit" disabled={act.busy}>Save</Button>
              {person.id !== me.id && (
                <Button
                  variant="danger"
                  disabled={act.busy}
                  onClick={() => {
                    if (!confirm(`Offboard ${person.name}? They lose portal access now, and you get a checklist of other access to remove.`)) return;
                    act.run(async () => {
                      const r = await api<{ openAccess: { system: string; level: string | null }[] }>(`/members/${person.id}/offboard`, { method: "POST" });
                      setChecklist(r.openAccess);
                    }, onChange);
                  }}
                >
                  Offboard
                </Button>
              )}
            </div>
          </form>
        ) : admin && !person.active ? (
          <Button onClick={() => act.run(() => api(`/members/${person.id}`, { method: "PATCH", body: { active: true } }), onChange)}>Reactivate</Button>
        ) : null}

        <div>
          <h3 className="font-bold text-drexel-navy">Access register</h3>
          {grants.error && <Notice>{grants.error}</Notice>}
          {grants.data && grants.data.grants.length === 0 && <p className="text-sm text-slate-600">No access recorded.</p>}
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {grants.data?.grants.map((g) => (
              <li key={g.id} className="flex items-start justify-between gap-3 py-2">
                <span className={g.revoked_at ? "text-slate-500 line-through" : ""}>
                  <strong>{g.system}</strong>{g.level ? ` · ${g.level}` : ""}
                  <span className="block text-xs text-slate-600 no-underline">
                    given {when(g.granted_at)} by {g.granted_by}{g.revoked_at ? `; removed ${when(g.revoked_at)} by ${g.revoked_by}` : ""}
                  </span>
                </span>
                {admin && !g.revoked_at && (
                  <Button variant="quiet" disabled={act.busy} onClick={() => act.run(() => api(`/access/${g.id}`, { method: "PATCH", body: { revoked: true } }), grants.reload)}>
                    Mark removed
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {admin && grants.data && (
            <form
              className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-[1fr_1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const f = new FormData(form);
                act.run(() => api("/access", { method: "POST", body: { member_id: person.id, system: f.get("system"), level: f.get("level") || null } }), () => (form.reset(), grants.reload()));
              }}
            >
              <Field label="System">
                <select name="system" className={inputCls}>{grants.data.systems.map((s) => <option key={s}>{s}</option>)}</select>
              </Field>
              <Field label="Level (optional)"><input name="level" maxLength={80} placeholder="Editor, Owner…" className={inputCls} /></Field>
              <div className="flex items-end"><Button type="submit" disabled={act.busy}>Record</Button></div>
            </form>
          )}
        </div>
      </div>
    </Panel>
  );
}

export function Audit() {
  const [before, setBefore] = useState(0);
  const log = useLoad(() => api<{ entries: AuditEntry[] }>(`/audit${before ? `?before=${before}` : ""}`), String(before));
  const entries = log.data?.entries ?? [];
  return (
    <Panel title="Audit log" actions={before ? <Button variant="quiet" onClick={() => setBefore(0)}>Newest</Button> : undefined}>
      {log.error && <Notice>{log.error}</Notice>}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead><tr><th className={th}>When</th><th className={th}>Who</th><th className={th}>What</th><th className={th}>Detail</th></tr></thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td className={`${td} whitespace-nowrap`}>{when(e.at)}</td>
                <td className={td}>{e.actor_email}</td>
                <td className={td}>{e.action} {e.entity}{e.entity_id ? ` #${e.entity_id}` : ""}</td>
                <td className={`${td} max-w-md break-words font-mono text-xs text-slate-600`}>{e.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {entries.length === 100 && <Button className="mt-4" variant="quiet" onClick={() => setBefore(entries.at(-1)!.id)}>Older</Button>}
    </Panel>
  );
}
