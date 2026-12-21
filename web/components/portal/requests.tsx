"use client";

import { useState } from "react";
import { api, day, dollars, ref, when, type GsaRequest, type Me, type RequestStatus } from "./api";
import { Button, Chip, Field, inputCls, Notice, Panel, td, th, useAction, useLoad } from "./ui";

const STATUSES: RequestStatus[] = ["new", "triage", "approved", "declined", "done"];
type History = { at: string; actor_email: string; action: string; detail: string | null };

export function Requests({ me, kind, onChange, permissions }: { me: Me; kind?: "cosponsor"|"feedback"; onChange?:()=>void; permissions?:{edit:boolean;approve:boolean;redact:boolean} }) {
  const [filter, setFilter] = useState("open");
  const [openId, setOpenId] = useState<number | null>(null);
  const list = useLoad(() => api<{ requests: GsaRequest[]; counts: Record<string, number> }>(`/requests?${new URLSearchParams({...filter==="all"?{}:{status:filter},...kind?{kind}:{}})}`), filter+kind);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <Panel
        title="Requests"
        actions={
          <label className="text-sm">
            <span className="sr-only">Show</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="min-h-11 rounded-xl border border-slate-400/70 bg-white px-3">
              <option value="open">Open (new + triage)</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)} {list.data?.counts[s] ? `(${list.data.counts[s]})` : ""}</option>
              ))}
              <option value="all">All</option>
            </select>
          </label>
        }
      >
        {list.error && <Notice>{list.error}</Notice>}
        {list.data && list.data.requests.length === 0 && <p className="text-slate-600">Nothing here.</p>}
        {list.data && list.data.requests.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr><th className={th}>Ref</th><th className={th}>Request</th><th className={th}>Event date</th><th className={th}>Status</th><th className={th}>Received</th></tr>
              </thead>
              <tbody>
                {list.data.requests.map((r) => (
                  <tr key={r.id} className={`cursor-pointer hover:bg-slate-50 ${openId === r.id ? "bg-sky-50" : ""}`} onClick={() => setOpenId(r.id)}>
                    <td className={td}>
                      <button type="button" className="font-semibold text-drexel-blue underline" onClick={() => setOpenId(r.id)}>{ref(r.id)}</button>
                    </td>
                    <td className={td}>
                      {r.kind === "cosponsor" ? (
                        <><strong>{r.event_title}</strong><br /><span className="text-slate-600">{r.org_name}</span></>
                      ) : (
                        <><strong>Feedback</strong><br /><span className="line-clamp-2 text-slate-600">{r.details}</span></>
                      )}
                    </td>
                    <td className={td}>{day(r.event_date)}</td>
                    <td className={td}><Chip value={r.status} /></td>
                    <td className={td}>{when(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {openId !== null && <RequestDetail key={openId} id={openId} me={me} permissions={permissions} onChange={()=>{list.reload();onChange?.();}} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function RequestDetail({ id, me, onChange, onClose, permissions }: { id: number; me: Me; onChange: () => void; onClose: () => void; permissions?:{edit:boolean;approve:boolean;redact:boolean} }) {
  const one = useLoad(() => api<{ request: GsaRequest; history: History[] }>(`/requests/${id}`), String(id));
  const save = useAction();
  const [saved, setSaved] = useState(false);
  const r = one.data?.request;
  const edit=permissions?.edit??true, approve=permissions?.approve??true, redact=permissions?.redact??(me.role==="admin");

  const submit = (form: HTMLFormElement) => {
    const f = new FormData(form);
    setSaved(false);
    save.run(
      () =>
        api(`/requests/${id}`, {
          method: "PATCH",
          body: {
            ...(f.has("status")?{status:f.get("status")} : {}),
            owner_email: f.get("owner_email") || null,
            ...(approve ? {decision_note: f.get("decision_note") || null, funding_approved: f.get("funding_approved") || null} : {}),
          },
        }),
      () => {
        setSaved(true);
        one.reload();
        onChange();
      },
    );
  };

  return (
    <Panel title={ref(id)} actions={<Button variant="quiet" onClick={onClose}>Close</Button>}>
      {one.error && <Notice>{one.error}</Notice>}
      {r && (
        <div className="space-y-5">
          <dl className="grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-slate-600">Type</dt><dd>{r.kind === "cosponsor" ? "Co-sponsorship" : "Feedback"}</dd>
            {r.org_name && (<><dt className="text-slate-600">Organization</dt><dd>{r.org_name}</dd></>)}
            {r.event_title && (<><dt className="text-slate-600">Event</dt><dd>{r.event_title}</dd></>)}
            {r.event_date && (<><dt className="text-slate-600">Date</dt><dd>{day(r.event_date)}</dd></>)}
            {r.expected_attendance != null && (<><dt className="text-slate-600">Attendance</dt><dd>{r.expected_attendance}</dd></>)}
            {r.funding_requested_cents != null && (<><dt className="text-slate-600">Requested</dt><dd>{dollars(r.funding_requested_cents)}</dd></>)}
            <dt className="text-slate-600">Contact</dt>
            <dd>{r.contact_name ?? "—"}{r.contact_email && (<> · <a className="text-drexel-blue underline" href={`mailto:${r.contact_email}?subject=${encodeURIComponent(`Your GSA request ${ref(r.id)}`)}`}>{r.contact_email}</a></>)}</dd>
            <dt className="text-slate-600">Received</dt><dd>{when(r.created_at)}</dd>
          </dl>
          <p className="whitespace-pre-wrap border-l-4 border-slate-200 pl-3 text-sm">{r.details}</p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(e.currentTarget);
            }}
            className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2"
          >
            <Field label="Status">
              <select name="status" defaultValue={r.status} className={inputCls} disabled={!edit||(!approve&&["approved","declined","done"].includes(r.status))}>
                {STATUSES.filter(s=>approve||s===r.status||["new","triage"].includes(s)).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Owner (email)"><input disabled={!edit} name="owner_email" type="email" defaultValue={r.owner_email ?? ""} placeholder={me.email} className={inputCls} /></Field>
            {r.kind === "cosponsor" && (
              <Field label="Funding approved ($)"><input disabled={!edit||!approve} name="funding_approved" type="number" min={0} step="0.01" defaultValue={r.funding_approved_cents != null ? r.funding_approved_cents / 100 : ""} className={inputCls} /></Field>
            )}
            <Field label="Decision note (required to approve or decline)" className="sm:col-span-2">
              <textarea disabled={!edit||!approve} name="decision_note" rows={3} defaultValue={r.decision_note ?? ""} className={inputCls} />
            </Field>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button type="submit" disabled={save.busy||!edit}>{save.busy ? "Saving…" : "Save"}</Button>
              {me.role === "admin" && redact && ["approved", "declined", "done"].includes(r.status) && r.contact_email && (
                <Button
                  variant="danger"
                  disabled={save.busy}
                  onClick={() => {
                    if (confirm("Remove the submitter's name, email and message? The decision and history stay.")) {
                      save.run(() => api(`/requests/${id}`, { method: "DELETE" }), () => (one.reload(), onChange()));
                    }
                  }}
                >
                  Remove personal details
                </Button>
              )}
            </div>
            {save.error && <div className="sm:col-span-2"><Notice>{save.error}</Notice></div>}
            {saved && <div className="sm:col-span-2"><Notice kind="ok">Saved.</Notice></div>}
          </form>

          {one.data && one.data.history.length > 0 && (
            <div className="border-t border-slate-200 pt-4">
              <h3 className="text-sm font-bold text-drexel-navy">History</h3>
              <ul className="mt-2 space-y-1 text-xs text-slate-700">
                {one.data.history.map((h, i) => (
                  <li key={i}>{when(h.at)} · {h.actor_email} · {h.action}{h.detail && h.action === "update" ? ` · ${Object.keys(JSON.parse(h.detail)).join(", ")}` : ""}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

