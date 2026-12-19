"use client";

import { useState } from "react";
import { api, when, type AuditEntry, type Grant, type Member } from "./api";
import { Button, Field, inputCls, Notice, Panel, td, th, useAction, useLoad } from "./ui";

/** Which outside systems someone was given access to. */
export function AccessRegister({ person, admin }: { person: Pick<Member,"id">; admin: boolean }) {
  const grants = useLoad(() => api<{ grants: Grant[]; systems: string[] }>(`/access?member_id=${person.id}`), String(person.id));
  const act = useAction();
  return (
    <section>
          <h3 className="text-xl font-semibold text-drexel-navy">Access to other systems</h3>
          {act.error && <Notice>{act.error}</Notice>}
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
    </section>
  );
}

export function Audit() {
  const [before, setBefore] = useState(0);
  const log = useLoad(() => api<{ entries: AuditEntry[] }>(`/audit${before ? `?before=${before}` : ""}`), String(before));
  const entries = log.data?.entries ?? [];
  return (
    <Panel title="Change log" actions={before ? <Button variant="quiet" onClick={() => setBefore(0)}>Newest</Button> : undefined}>
      {log.error && <Notice>{log.error}</Notice>}
      {log.data && entries.length === 0 && <p>No changes recorded yet.</p>}
      <div className={entries.length ? "overflow-x-auto" : "hidden"}>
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

