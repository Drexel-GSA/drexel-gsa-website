"use client";

import { useState } from "react";
import { api, DEPARTMENTS, type Me } from "./api";
import { Button, Field, inputCls, Notice, Panel, Sheet, td, th, useAction, useLoad } from "./ui";
import { fromLocal } from "./website-parts";

type Status = "submitted" | "approved" | "ordered" | "purchased" | "receipts_in" | "reconciled" | "declined" | "canceled";
type Purchase = { id: number; department: string; title: string; vendor: string | null; amount_cents: number; actual_cents: number | null; method: "tbd" | "pr" | "po" | "card"; plan_id: number | null; cosponsor: number; needed_by: string | null; status: Status; receipt_checks: Record<string, boolean>; notes: string | null; finance_note: string | null; requested_by: number; requester: string | null; created_at: string };
type Budget = { department: string; spent: number; committed: number; allocated: number; left: number; used: number; alert: "75" | "90" | null };
type Booking = { id: number; member_id: number; member_name: string | null; purpose: string; starts_at: string; due_at: string; returned_at: string | null; late: { days: number; cents: number }; out: boolean };
type Data = { fy: string; finance: boolean; purchases: Purchase[]; budget: Budget[]; plans: { id: number; title: string; event_date: string }[]; card: Booking[] };

const LABEL: Record<Status, string> = { submitted: "Submitted", approved: "Approved", ordered: "PR/PO entered", purchased: "Purchased", receipts_in: "Receipts in", reconciled: "Reconciled", declined: "Declined", canceled: "Canceled" };
const FLOW: Status[] = ["submitted", "approved", "ordered", "purchased", "receipts_in", "reconciled"];
const METHOD = { tbd: "Not decided", pr: "Purchase request (PR)", po: "Purchase order (PO)", card: "SORC card" };
const CHECKS = [
  { key: "itemized", label: "Itemized receipt (not just a card slip)" },
  { key: "sent", label: "Sent to the VP Finance by the approved channel" },
  { key: "matches", label: "Total matches what was approved" },
];
const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function Finance({ me }: { me: Me }) {
  const [fy, setFy] = useState("");
  const { data, error, reload } = useLoad(() => api<Data>(`/finance${fy ? `?fy=${fy}` : ""}`), fy);
  const [tab, setTab] = useState<"purchases" | "card" | "budget">("purchases");
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p className="text-slate-600">Loading…</p>;
  const [y] = data.fy.split("-").map(Number);
  const tabs = [["purchases", "Purchases"], ["card", "SORC card"], ["budget", "Budgets"]] as const;

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-lg text-slate-700">
        Track every purchase from request to reconciled, book the SORC card, and see budget against spend. Receipts go to the VP Finance by the approved channel. Never put receipts, card numbers or bank details in the portal.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map(([k, l]) => (
          <Button key={k} variant={tab === k ? "primary" : "quiet"} onClick={() => setTab(k)}>{l}</Button>
        ))}
        <span className="ml-auto flex items-center gap-2 text-slate-700">
          Fiscal year
          <Button variant="quiet" aria-label="Previous year" onClick={() => setFy(`${y - 1}-${String(y % 100).padStart(2, "0")}`)}>‹</Button>
          <strong>{data.fy}</strong>
          <Button variant="quiet" aria-label="Next year" onClick={() => setFy(`${y + 1}-${String((y + 2) % 100).padStart(2, "0")}`)}>›</Button>
        </span>
      </div>
      {tab === "purchases" && <Purchases me={me} data={data} reload={reload} />}
      {tab === "card" && <Card me={me} data={data} reload={reload} />}
      {tab === "budget" && <Budgets data={data} reload={reload} />}
    </div>
  );
}

function Purchases({ me, data, reload }: { me: Me; data: Data; reload: () => void }) {
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [show, setShow] = useState<"open" | "all">("open");
  const list = data.purchases.filter((p) => show === "all" || !["reconciled", "declined", "canceled"].includes(p.status));
  const current = data.purchases.find((p) => p.id === open) ?? null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => setAdding(true)}>New purchase request</Button>
        <Button variant="quiet" onClick={() => setShow(show === "all" ? "open" : "all")}>{show === "all" ? "Open only" : "Show finished too"}</Button>
      </div>
      <p className="text-sm text-slate-600">Fill the Purchase Request Protocol MS Form too, with quotes attached there. This page tracks where the request is.</p>
      {list.length === 0 ? (
        <p className="text-slate-600">No {show === "open" ? "open " : ""}purchase requests{data.finance ? "" : " for your department"} in {data.fy}.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] border-collapse">
            <thead><tr><th className={th}>Ref</th><th className={th}>What</th><th className={th}>Department</th><th className={th}>Amount</th><th className={th}>Needed by</th><th className={th}>Status</th></tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(p.id)}>
                  <td className={td}>PR-{String(p.id).padStart(4, "0")}</td>
                  <td className={td}><span className="font-semibold text-drexel-navy">{p.title}</span>{p.vendor ? <span className="text-slate-600"> · {p.vendor}</span> : null}{p.cosponsor ? <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-xs">Co-sponsor</span> : null}</td>
                  <td className={td}>{p.department}</td>
                  <td className={td}>{usd(p.actual_cents ?? p.amount_cents)}</td>
                  <td className={td}>{p.needed_by ?? "—"}</td>
                  <td className={td}><StatusChip s={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <NewPurchase me={me} plans={data.plans} finance={data.finance} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
      {current && <PurchaseSheet me={me} p={current} finance={data.finance} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}

function StatusChip({ s }: { s: Status }) {
  const cls = s === "reconciled" ? "bg-green-100 text-green-900" : s === "declined" || s === "canceled" ? "bg-slate-200 text-slate-700" : s === "submitted" ? "bg-amber-100 text-amber-900" : "bg-blue-100 text-blue-900";
  return <span className={`rounded-full px-3 py-1 text-sm font-semibold ${cls}`}>{LABEL[s]}</span>;
}

function NewPurchase({ me, plans, finance, onClose, onSaved }: { me: Me; plans: Data["plans"]; finance: boolean; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [f, setF] = useState({ title: "", amount: "", vendor: "", method: "tbd", needed_by: "", plan_id: "", cosponsor: false, notes: "", department: me.department ?? "" });
  return (
    <Sheet label="New purchase request" onClose={onClose}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-2xl font-semibold text-drexel-navy">New purchase request</h2>
        <Field label="What is it for?"><input className={inputCls} maxLength={150} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Hot chocolate and snacks for Winter Chill" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Estimated amount ($)"><input inputMode="decimal" className={inputCls} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="250.00" /></Field>
          <Field label="Vendor (optional)"><input className={inputCls} maxLength={120} value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></Field>
          <Field label="Needed by"><input type="date" className={inputCls} value={f.needed_by} onChange={(e) => setF({ ...f, needed_by: e.target.value })} /></Field>
          <Field label="How to pay (Finance decides)">
            <select className={inputCls} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{Object.entries(METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </Field>
          <Field label="Event plan (optional)">
            <select className={inputCls} value={f.plan_id} onChange={(e) => setF({ ...f, plan_id: e.target.value })}>
              <option value="">None</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.event_date})</option>)}
            </select>
          </Field>
          {finance && (
            <Field label="Department">
              <select className={inputCls} value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })}>{[...new Set([f.department, ...DEPARTMENTS])].filter(Boolean).map((d) => <option key={d}>{d}</option>)}</select>
            </Field>
          )}
        </div>
        <label className="flex items-center gap-3"><input type="checkbox" className="size-5" checked={f.cosponsor} onChange={(e) => setF({ ...f, cosponsor: e.target.checked })} /> Co-sponsorship funding</label>
        <Field label="Notes (no card or bank details)"><textarea className={`${inputCls} min-h-24`} maxLength={1500} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        {act.error && <Notice>{act.error}</Notice>}
        <Button disabled={act.busy || !f.title.trim() || !f.amount} onClick={() => act.run(() => api("/finance/purchases", { method: "POST", body: { ...f, plan_id: f.plan_id ? Number(f.plan_id) : null, needed_by: f.needed_by || null } }), onSaved)}>Send to Finance</Button>
        <p className="text-sm text-slate-600">Purchase requests are due at least two weeks before the event.</p>
      </div>
    </Sheet>
  );
}

function PurchaseSheet({ me, p, finance, onClose, onSaved }: { me: Me; p: Purchase; finance: boolean; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [actual, setActual] = useState(p.actual_cents != null ? (p.actual_cents / 100).toFixed(2) : "");
  const [note, setNote] = useState(p.finance_note ?? "");
  const mine = p.requested_by === me.id;
  const patch = (body: Record<string, unknown>) => act.run(() => api(`/finance/purchases/${p.id}`, { method: "PATCH", body }), onSaved);
  const step = FLOW.indexOf(p.status);
  const next = step >= 0 && step < FLOW.length - 1 ? FLOW[step + 1] : null;
  const requesterNext = mine && !finance ? (p.status === "approved" || p.status === "ordered" ? "purchased" : p.status === "purchased" ? "receipts_in" : null) : null;
  return (
    <Sheet label={p.title} onClose={onClose}>
      <div className="space-y-6 p-6 sm:p-8">
        <div>
          <p className="text-sm text-slate-500">PR-{String(p.id).padStart(4, "0")} · {p.department} · requested by {p.requester ?? "someone"}</p>
          <h2 className="text-2xl font-semibold text-drexel-navy">{p.title}</h2>
          <p className="mt-1 text-slate-700">{usd(p.amount_cents)} estimated{p.actual_cents != null ? ` · ${usd(p.actual_cents)} actual` : ""}{p.vendor ? ` · ${p.vendor}` : ""} · {METHOD[p.method]}{p.needed_by ? ` · needed by ${p.needed_by}` : ""}</p>
          {p.notes && <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4">{p.notes}</p>}
          {p.finance_note && <p className="mt-3 rounded-2xl bg-blue-50 p-4"><strong>Finance:</strong> {p.finance_note}</p>}
        </div>
        <ol className="flex flex-wrap gap-2">
          {FLOW.map((s, i) => (
            <li key={s} className={`rounded-full px-3 py-1 text-sm ${p.status === s ? "bg-drexel-navy font-semibold text-white" : step > i ? "bg-green-100 text-green-900" : "bg-slate-100 text-slate-600"}`}>{LABEL[s]}</li>
          ))}
          {(p.status === "declined" || p.status === "canceled") && <li className="rounded-full bg-slate-300 px-3 py-1 text-sm font-semibold">{LABEL[p.status]}</li>}
        </ol>
        {act.error && <Notice>{act.error}</Notice>}

        {(p.status === "purchased" || p.status === "receipts_in" || p.status === "reconciled") && (mine || finance) && (
          <Panel title="Receipt checks">
            <p className="mb-3 text-sm text-slate-600">Ticks only. The receipt itself goes to the VP Finance, never here.</p>
            {CHECKS.map((c) => (
              <label key={c.key} className="flex items-center gap-3 py-1.5">
                <input type="checkbox" className="size-5" disabled={act.busy || p.status === "reconciled"} checked={Boolean(p.receipt_checks[c.key])} onChange={(e) => patch({ receipt_checks: { [c.key]: e.target.checked } })} /> {c.label}
              </label>
            ))}
          </Panel>
        )}

        <div className="flex flex-wrap gap-3">
          {finance && next && p.status !== "declined" && p.status !== "canceled" && <Button disabled={act.busy} onClick={() => patch({ status: next, ...(actual ? { actual } : {}) })}>Move to {LABEL[next]}</Button>}
          {finance && p.status === "submitted" && <Button variant="danger" disabled={act.busy} onClick={() => patch({ status: "declined", finance_note: note || null })}>Decline</Button>}
          {requesterNext && <Button disabled={act.busy} onClick={() => patch({ status: requesterNext })}>Mark {LABEL[requesterNext].toLowerCase()}</Button>}
          {mine && p.status === "submitted" && <Button variant="quiet" disabled={act.busy} onClick={() => patch({ status: "canceled" })}>Cancel request</Button>}
        </div>

        {finance && (
          <Panel title="Finance">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Actual amount ($)"><input inputMode="decimal" className={inputCls} value={actual} onChange={(e) => setActual(e.target.value)} /></Field>
              <Field label="Payment method">
                <select className={inputCls} value={p.method} onChange={(e) => patch({ method: e.target.value })}>{Object.entries(METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </Field>
            </div>
            <Field label="Note to the requester" className="mt-4"><input className={inputCls} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="mt-4"><Button variant="quiet" disabled={act.busy} onClick={() => patch({ finance_note: note || null, ...(actual ? { actual } : {}) })}>Save</Button></div>
          </Panel>
        )}
      </div>
    </Sheet>
  );
}

function Card({ me, data, reload }: { me: Me; data: Data; reload: () => void }) {
  const act = useAction();
  const [f, setF] = useState({ starts: "", due: "", purpose: "" });
  const out = data.card.find((b) => b.out && !b.returned_at);
  const upcoming = data.card.filter((b) => !b.returned_at).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const past = data.card.filter((b) => b.returned_at);
  const book = () => act.run(() => api("/finance/card", { method: "POST", body: { starts_at: fromLocal(f.starts), due_at: fromLocal(f.due), purpose: f.purpose } }), () => { setF({ starts: "", due: "", purpose: "" }); reload(); });
  const patch = (id: number, body: Record<string, unknown>) => act.run(() => api(`/finance/card/${id}`, { method: "PATCH", body }), reload);
  return (
    <div className="space-y-5">
      <div className={`rounded-3xl p-5 ${out ? (out.late.days ? "bg-red-50" : "bg-amber-50") : "bg-green-50"}`}>
        <p className="text-lg font-semibold text-drexel-navy">{out ? `The card is out with ${out.member_name ?? "someone"}` : "The SORC card is in"}</p>
        {out && <p className="text-slate-700">Due back {when(out.due_at)}.{out.late.days ? ` Late by ${out.late.days} day${out.late.days === 1 ? "" : "s"}: ${usd(out.late.cents)} so far.` : ""}</p>}
        <p className="mt-1 text-sm text-slate-600">Late returns cost $25 a day. Return it to the VP Finance on time.</p>
      </div>
      <Panel title="Book the card">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pick up"><input type="datetime-local" className={inputCls} value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} /></Field>
          <Field label="Return by (72 hours at most)"><input type="datetime-local" className={inputCls} value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
        </div>
        <Field label="What for" className="mt-4"><input className={inputCls} maxLength={200} value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="Costco run for the Produce Pop-Up (PR-0012)" /></Field>
        {act.error && <div className="mt-3"><Notice>{act.error}</Notice></div>}
        <div className="mt-4"><Button disabled={act.busy || !f.starts || !f.due || !f.purpose.trim()} onClick={book}>Book</Button></div>
      </Panel>
      <Panel title="Bookings">
        {upcoming.length + past.length === 0 ? <p className="text-slate-600">No bookings yet.</p> : (
          <ul className="divide-y divide-slate-200">
            {[...upcoming, ...past].map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-drexel-navy">{b.member_name ?? "Someone"} · {b.purpose}</p>
                  <p className="text-sm text-slate-600">{when(b.starts_at)} → {when(b.due_at)}{b.returned_at ? ` · back ${when(b.returned_at)}` : ""}{b.late.days ? ` · ${b.late.days} day${b.late.days === 1 ? "" : "s"} late (${usd(b.late.cents)})` : ""}</p>
                </div>
                <div className="flex gap-2">
                  {data.finance && b.out && <Button disabled={act.busy} onClick={() => patch(b.id, { returned: true })}>Card is back</Button>}
                  {!b.returned_at && ((b.member_id === me.id && !b.out) || data.finance) && <Button variant="quiet" disabled={act.busy} onClick={() => patch(b.id, { canceled: true })}>Cancel</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Budgets({ data, reload }: { data: Data; reload: () => void }) {
  const act = useAction();
  const [edit, setEdit] = useState<Record<string, string>>({});
  const depts = data.finance ? [...new Set([...DEPARTMENTS, ...data.budget.map((b) => b.department)])] : data.budget.map((b) => b.department);
  if (!depts.length) return <p className="text-slate-600">No budget set for your department in {data.fy} yet.</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {depts.map((d) => {
        const b = data.budget.find((x) => x.department === d) ?? { department: d, spent: 0, committed: 0, allocated: 0, left: 0, used: 0, alert: null };
        const pct = (n: number) => (b.allocated ? Math.min(100, (n / b.allocated) * 100) : 0);
        return (
          <div key={d} className="rounded-3xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-xl font-semibold text-drexel-navy">{d}</h3>
              {b.alert && <span className={`rounded-full px-3 py-1 text-sm font-semibold ${b.alert === "90" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>{b.alert}% used</span>}
            </div>
            {b.allocated ? (
              <>
                <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-slate-100">
                  <div className="bg-drexel-navy" style={{ width: `${pct(b.spent)}%` }} />
                  <div className="bg-sky-400" style={{ width: `${Math.max(0, Math.min(100 - pct(b.spent), pct(b.committed)))}%` }} />
                </div>
                <p className="mt-2 text-sm text-slate-700">{usd(b.spent)} spent · {usd(b.committed)} approved, not yet bought · <strong>{usd(b.left)} left</strong> of {usd(b.allocated)}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-600">No budget set. {usd(b.spent + b.committed)} spent or approved.</p>
            )}
            {data.finance && (
              <div className="mt-4 flex items-end gap-2">
                <Field label={`Budget for ${data.fy} ($)`}><input inputMode="decimal" className={`${inputCls} w-40`} value={edit[d] ?? (b.allocated ? (b.allocated / 100).toFixed(2) : "")} onChange={(e) => setEdit({ ...edit, [d]: e.target.value })} /></Field>
                <Button variant="quiet" disabled={act.busy || edit[d] === undefined} onClick={() => act.run(() => api("/finance/budget", { method: "PUT", body: { fiscal_year: data.fy, department: d, allocated: edit[d] } }), () => { setEdit({}); reload(); })}>Save</Button>
              </div>
            )}
          </div>
        );
      })}
      {act.error && <Notice>{act.error}</Notice>}
    </div>
  );
}
