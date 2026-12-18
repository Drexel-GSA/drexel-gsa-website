"use client";

import { useState } from "react";
import { api, type Me } from "./api";
import { Button, Field, inputCls, Notice, Panel, Sheet, td, th, useAction, useLoad } from "./ui";

type Item = { id: number; name: string; kind: "equipment" | "supply"; category: string | null; quantity: number; unit: string | null; low_at: number | null; location: string | null; condition: "good" | "worn" | "needs_repair" | "retired"; notes: string | null; out: number; available: number; low: boolean };
type Loan = { id: number; item_id: number; item_name: string; quantity: number; member_id: number; member_name: string | null; plan_title: string | null; purpose: string | null; out_at: string; due_on: string; returned_at: string | null; overdue: boolean };
type Data = { today: string; manager: boolean; items: Item[]; loans: Loan[]; plans: { id: number; title: string; event_date: string }[]; members: { id: number; name: string }[] };

const COND = { good: "Good", worn: "Worn", needs_repair: "Needs repair", retired: "Retired" };
const day = (ymd: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`));
const plusDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function Inventory({ me }: { me: Me }) {
  const { data, error, reload } = useLoad(() => api<Data>("/inventory"));
  const [tab, setTab] = useState<"items" | "out">("items");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"all" | "equipment" | "supply">("all");
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p className="text-slate-600">Loading…</p>;

  const open_ = data.loans.filter((l) => !l.returned_at);
  const overdue = open_.filter((l) => l.overdue);
  const mine = open_.filter((l) => l.member_id === me.id);
  const low = data.items.filter((i) => i.low);
  const shown = data.items.filter((i) => (kind === "all" || i.kind === kind) && (!q || `${i.name} ${i.category ?? ""} ${i.location ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const current = data.items.find((i) => i.id === open) ?? null;

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-lg text-slate-700">
        Everything the GSA owns. Borrow equipment (banners, coolers, tablecloths) for an event and bring it back by the due date. Log supplies you use so Student Life knows when to restock.
      </p>
      <div className="flex flex-wrap gap-3">
        {overdue.length > 0 && <span className="rounded-full bg-red-100 px-3 py-1.5 font-semibold text-red-800">{overdue.length} overdue</span>}
        {low.length > 0 && <span className="rounded-full bg-amber-100 px-3 py-1.5 font-semibold text-amber-900">{low.length} low on stock</span>}
        {mine.length > 0 && <span className="rounded-full bg-blue-100 px-3 py-1.5 font-semibold text-blue-900">You have {mine.length} item{mine.length === 1 ? "" : "s"} out</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={tab === "items" ? "primary" : "quiet"} onClick={() => setTab("items")}>Items</Button>
        <Button variant={tab === "out" ? "primary" : "quiet"} onClick={() => setTab("out")}>Checked out ({open_.length})</Button>
        {data.manager && <Button variant="quiet" className="ml-auto" onClick={() => setAdding(true)}>+ Add item</Button>}
      </div>

      {tab === "items" && (
        <>
          <div className="flex flex-wrap gap-3">
            <input className={`${inputCls} max-w-sm`} placeholder="Search items, categories, places" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className={`${inputCls} max-w-48`} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="all">Everything</option><option value="equipment">Equipment</option><option value="supply">Supplies</option>
            </select>
          </div>
          {shown.length === 0 ? (
            <p className="text-slate-600">{data.items.length ? "Nothing matches." : data.manager ? "No items yet. Add the first one." : "No items yet. Student Life adds them."}</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full min-w-[700px] border-collapse">
                <thead><tr><th className={th}>Item</th><th className={th}>Type</th><th className={th}>Where</th><th className={th}>Available</th><th className={th}>Condition</th></tr></thead>
                <tbody>
                  {shown.map((i) => (
                    <tr key={i.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(i.id)}>
                      <td className={td}><span className="font-semibold text-drexel-navy">{i.name}</span>{i.category ? <span className="text-slate-600"> · {i.category}</span> : null}</td>
                      <td className={td}>{i.kind === "equipment" ? "Equipment" : "Supply"}</td>
                      <td className={td}>{i.location ?? "—"}</td>
                      <td className={td}>
                        {i.kind === "equipment" ? `${i.available} of ${i.quantity}` : `${i.quantity}${i.unit ? ` ${i.unit}` : ""}`}
                        {i.low && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Low</span>}
                      </td>
                      <td className={td}>{COND[i.condition]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "out" && <Loans me={me} data={data} reload={reload} />}
      {adding && <ItemForm onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
      {current && <ItemSheet me={me} item={current} data={data} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}

function Loans({ me, data, reload }: { me: Me; data: Data; reload: () => void }) {
  const act = useAction();
  const list = [...data.loans].sort((a, b) => Number(Boolean(a.returned_at)) - Number(Boolean(b.returned_at)) || a.due_on.localeCompare(b.due_on));
  if (!list.length) return <p className="text-slate-600">Nothing checked out.</p>;
  return (
    <div className="space-y-3">
      {act.error && <Notice>{act.error}</Notice>}
      <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
        {list.map((l) => (
          <li key={l.id} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${l.overdue ? "bg-red-50" : ""}`}>
            <div>
              <p className="font-semibold text-drexel-navy">{l.quantity > 1 ? `${l.quantity} × ` : ""}{l.item_name} <span className="font-normal text-slate-600">· {l.member_name ?? "someone"}</span></p>
              <p className="text-sm text-slate-600">
                {l.returned_at ? `Returned ${l.returned_at.slice(0, 10)}` : `${l.overdue ? "Overdue, was due" : "Due"} ${day(l.due_on)}`}
                {l.plan_title ? ` · for ${l.plan_title}` : l.purpose ? ` · ${l.purpose}` : ""}
              </p>
            </div>
            {!l.returned_at && (l.member_id === me.id || data.manager) && (
              <Button disabled={act.busy} onClick={() => act.run(() => api(`/inventory/loans/${l.id}`, { method: "PATCH", body: { returned: true } }), reload)}>Mark returned</Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemSheet({ me, item: i, data, onClose, onSaved }: { me: Me; item: Item; data: Data; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [loan, setLoan] = useState({ quantity: 1, due_on: plusDays(data.today, 7), plan_id: "", purpose: "", member_id: me.id });
  const [use, setUse] = useState({ n: "", reason: "", plan_id: "" });
  const [editing, setEditing] = useState(false);
  const loans = data.loans.filter((l) => l.item_id === i.id && !l.returned_at);
  return (
    <Sheet label={i.name} onClose={onClose}>
      <div className="space-y-6 p-6 sm:p-8">
        <div>
          <p className="text-sm text-slate-500">{i.kind === "equipment" ? "Equipment" : "Supply"}{i.category ? ` · ${i.category}` : ""}</p>
          <h2 className="text-2xl font-semibold text-drexel-navy">{i.name}</h2>
          <p className="mt-1 text-slate-700">
            {i.kind === "equipment" ? `${i.available} of ${i.quantity} available` : `${i.quantity}${i.unit ? ` ${i.unit}` : ""} on hand${i.low_at != null ? ` (restock at ${i.low_at})` : ""}`} · {COND[i.condition]}{i.location ? ` · ${i.location}` : ""}
          </p>
          {i.notes && <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4">{i.notes}</p>}
        </div>
        {act.error && <Notice>{act.error}</Notice>}

        {i.kind === "equipment" && i.condition !== "retired" && (
          <Panel title="Borrow">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="How many"><input type="number" min={1} max={Math.max(1, i.available)} className={inputCls} value={loan.quantity} onChange={(e) => setLoan({ ...loan, quantity: Number(e.target.value) })} /></Field>
              <Field label="Return by (30 days at most)"><input type="date" className={inputCls} value={loan.due_on} onChange={(e) => setLoan({ ...loan, due_on: e.target.value })} /></Field>
              <Field label="For an event plan (optional)">
                <select className={inputCls} value={loan.plan_id} onChange={(e) => setLoan({ ...loan, plan_id: e.target.value })}>
                  <option value="">None</option>{data.plans.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.event_date})</option>)}
                </select>
              </Field>
              {data.manager ? (
                <Field label="Borrower">
                  <select className={inputCls} value={loan.member_id} onChange={(e) => setLoan({ ...loan, member_id: Number(e.target.value) })}>{data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                </Field>
              ) : (
                <Field label="What for (optional)"><input className={inputCls} maxLength={200} value={loan.purpose} onChange={(e) => setLoan({ ...loan, purpose: e.target.value })} /></Field>
              )}
            </div>
            <div className="mt-4"><Button disabled={act.busy || i.available < 1} onClick={() => act.run(() => api("/inventory/loans", { method: "POST", body: { item_id: i.id, ...loan, plan_id: loan.plan_id ? Number(loan.plan_id) : null } }), onSaved)}>{i.available < 1 ? "All checked out" : "Check out"}</Button></div>
            {loans.length > 0 && <p className="mt-3 text-sm text-slate-600">Out now: {loans.map((l) => `${l.member_name ?? "someone"} (due ${day(l.due_on)})`).join(", ")}</p>}
          </Panel>
        )}

        {i.kind === "supply" && (
          <Panel title="Log supplies">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={`How many${i.unit ? ` (${i.unit})` : ""}`}><input type="number" min={1} className={inputCls} value={use.n} onChange={(e) => setUse({ ...use, n: e.target.value })} /></Field>
              <Field label="Event plan (optional)">
                <select className={inputCls} value={use.plan_id} onChange={(e) => setUse({ ...use, plan_id: e.target.value })}>
                  <option value="">None</option>{data.plans.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </Field>
              <Field label="Note (optional)"><input className={inputCls} maxLength={200} value={use.reason} onChange={(e) => setUse({ ...use, reason: e.target.value })} /></Field>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button disabled={act.busy || !use.n} onClick={() => act.run(() => api(`/inventory/items/${i.id}`, { method: "PATCH", body: { use: Number(use.n), reason: use.reason || null, plan_id: use.plan_id ? Number(use.plan_id) : null } }), () => { setUse({ n: "", reason: "", plan_id: "" }); onSaved(); })}>Used</Button>
              {data.manager && <Button variant="quiet" disabled={act.busy || !use.n} onClick={() => act.run(() => api(`/inventory/items/${i.id}`, { method: "PATCH", body: { restock: Number(use.n), reason: use.reason || null } }), () => { setUse({ n: "", reason: "", plan_id: "" }); onSaved(); })}>Restocked</Button>}
            </div>
          </Panel>
        )}

        {data.manager && (editing ? <ItemForm item={i} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved(); }} inline /> : <Button variant="quiet" onClick={() => setEditing(true)}>Edit item</Button>)}
      </div>
    </Sheet>
  );
}

function ItemForm({ item, onClose, onSaved, inline }: { item?: Item; onClose: () => void; onSaved: () => void; inline?: boolean }) {
  const act = useAction();
  const [f, setF] = useState({ name: item?.name ?? "", kind: item?.kind ?? "equipment", category: item?.category ?? "", quantity: String(item?.quantity ?? 1), unit: item?.unit ?? "", low_at: item?.low_at != null ? String(item.low_at) : "", location: item?.location ?? "", condition: item?.condition ?? "good", notes: item?.notes ?? "" });
  const body = { ...f, quantity: Number(f.quantity), low_at: f.low_at === "" ? null : Number(f.low_at), category: f.category || null, unit: f.unit || null, location: f.location || null, notes: f.notes || null };
  const save = () => act.run(() => (item ? api(`/inventory/items/${item.id}`, { method: "PATCH", body }) : api("/inventory/items", { method: "POST", body })), onSaved);
  const form = (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><input className={inputCls} maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="GSA banner (6 ft)" /></Field>
        <Field label="Type">
          <select className={inputCls} disabled={Boolean(item)} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Item["kind"] })}>
            <option value="equipment">Equipment (borrowed and returned)</option><option value="supply">Supply (used up)</option>
          </select>
        </Field>
        <Field label="Category (optional)"><input className={inputCls} maxLength={60} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Tabling, Food service, Decor" /></Field>
        <Field label="Where it's kept"><input className={inputCls} maxLength={150} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="GSA Lounge closet, Main 010A" /></Field>
        <Field label={f.kind === "equipment" ? "How many we own" : "How many on hand"}><input type="number" min={0} className={inputCls} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
        {f.kind === "supply" && (
          <>
            <Field label="Unit (optional)"><input className={inputCls} maxLength={30} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="packs, boxes" /></Field>
            <Field label="Warn when down to"><input type="number" min={0} className={inputCls} value={f.low_at} onChange={(e) => setF({ ...f, low_at: e.target.value })} /></Field>
          </>
        )}
        {item && (
          <Field label="Condition">
            <select className={inputCls} value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value as Item["condition"] })}>{Object.entries(COND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </Field>
        )}
      </div>
      <Field label="Notes (optional)"><textarea className={`${inputCls} min-h-20`} maxLength={1000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      {act.error && <Notice>{act.error}</Notice>}
      <div className="flex gap-3"><Button disabled={act.busy || !f.name.trim()} onClick={save}>{item ? "Save" : "Add item"}</Button>{inline && <Button variant="quiet" onClick={onClose}>Cancel</Button>}</div>
    </div>
  );
  if (inline) return <Panel title="Edit item">{form}</Panel>;
  return (
    <Sheet label="Add item" onClose={onClose}>
      <div className="space-y-5 p-6 sm:p-8"><h2 className="text-2xl font-semibold text-drexel-navy">Add item</h2>{form}</div>
    </Sheet>
  );
}
