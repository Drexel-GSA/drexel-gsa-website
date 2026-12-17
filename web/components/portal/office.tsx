"use client";

import { useState, type ReactNode } from "react";
import { api, day, easternToday, photoUrl, when, type Me, type Member } from "./api";
import { Avatar } from "./look";
import { KIND_LABEL, KINDS, OPEN, STATUS_LABEL, type OfficeRow, type Status } from "./office-rules";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";

type Loaded = { rows: OfficeRow[]; spaces: string[]; review_on: string };
const tone: Record<Status, string> = {
  requested: "bg-drexel-gold/35 text-drexel-navy",
  active: "bg-emerald-100 text-emerald-900",
  removing: "bg-red-100 text-red-900",
  removed: "bg-slate-200 text-slate-700",
  declined: "bg-slate-200 text-slate-700",
  withdrawn: "bg-slate-200 text-slate-700",
};
const Status = ({ s }: { s: Status }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-[0.82rem] font-semibold whitespace-nowrap ${tone[s]}`}>{STATUS_LABEL[s]}</span>;

/** What a card, key or code is, in a line. */
const what = (r: OfficeRow) => [r.space, KIND_LABEL[r.kind], r.key_number && `no. ${r.key_number}`].filter(Boolean).join(" · ");

function history(r: OfficeRow) {
  const parts = [`asked ${when(r.requested_at)}${r.requested_by ? ` by ${r.requested_by}` : ""}`];
  if (r.granted_at) parts.push(`given ${when(r.granted_at)}`);
  if (r.closed_at) parts.push(`${STATUS_LABEL[r.status].toLowerCase()} ${when(r.closed_at)}`);
  return parts.join("; ");
}

/** The buttons an admin needs for one record, in the order they are usually needed. */
function Actions({ row, review, onDone }: { row: OfficeRow; review: string; onDone: () => void }) {
  const act = useAction();
  const [granting, setGranting] = useState(false);
  const move = (status: Status, ask?: string) => {
    if (ask && !confirm(ask)) return;
    act.run(() => api(`/office/${row.id}`, { method: "PATCH", body: { status } }), onDone);
  };
  return (
    <div className="mt-2">
      {act.error && <Notice>{act.error}</Notice>}
      {granting ? (
        <form
          className="mt-2 grid gap-3 rounded-2xl bg-white p-4 sm:grid-cols-[1fr_1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            act.run(() => api(`/office/${row.id}`, { method: "PATCH", body: { status: "active", kind: f.get("kind"), key_number: f.get("key_number") || null, review_on: f.get("review_on") } }), onDone);
          }}
        >
          <Field label="Given as">
            <select name="kind" defaultValue={row.kind} className={inputCls}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
          </Field>
          <Field label="Key or card number (optional)"><input name="key_number" maxLength={40} className={inputCls} /></Field>
          <Field label="Review by"><input name="review_on" type="date" required defaultValue={review} className={inputCls} /></Field>
          <div className="flex items-end gap-2"><Button type="submit" disabled={act.busy}>Save</Button><Button variant="quiet" onClick={() => setGranting(false)}>Cancel</Button></div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {row.status === "requested" && <Button disabled={act.busy} onClick={() => setGranting(true)}>Access given</Button>}
          {row.status === "requested" && <Button variant="quiet" disabled={act.busy} onClick={() => move("declined", `Decline ${row.member_name}'s request for ${row.space}?`)}>Decline</Button>}
          {row.status === "active" && <Button variant="quiet" disabled={act.busy} onClick={() => move("removing")}>Start removing</Button>}
          {(row.status === "active" || row.status === "removing") && (
            <Button variant={row.status === "removing" ? "primary" : "quiet"} disabled={act.busy} onClick={() => move("removed", `Confirm ${row.member_name} no longer has access to ${row.space}${row.kind === "key" ? " and the key is back" : ""}?`)}>
              {row.kind === "key" ? "Key returned" : "Access removed"}
            </Button>
          )}
          {row.status === "removing" && row.member_active ? <Button variant="quiet" disabled={act.busy} onClick={() => move("active")}>Keep access</Button> : null}
          {row.status === "active" && (
            <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
              Review by
              <input
                type="date"
                defaultValue={row.review_on ?? ""}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-2"
                onChange={(e) => e.target.value && act.run(() => api(`/office/${row.id}`, { method: "PATCH", body: { review_on: e.target.value } }), onDone)}
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function Group({ title, note, rows, children }: { title: string; note: string; rows: OfficeRow[]; children: (r: OfficeRow) => ReactNode }) {
  if (!rows.length) return null;
  return (
    <section className="mt-8 first:mt-0">
      <h3 className="text-xl font-semibold text-drexel-navy">{title} <span className="font-normal text-slate-500">{rows.length}</span></h3>
      <p className="text-sm text-slate-600">{note}</p>
      <ul className="mt-3 grid gap-3">{rows.map((r) => <li key={r.id} className="rounded-2xl bg-white/70 p-4 ring-1 ring-slate-200">{children(r)}</li>)}</ul>
    </section>
  );
}

/** Admin page: every card, key and code, grouped by what needs doing. */
export function Office() {
  const data = useLoad(() => api<Loaded>("/office"));
  const people = useLoad(() => api<{ members: Member[] }>("/members"));
  const who = (id: number) => people.data?.members.find((m) => m.id === id);
  const [showPast, setShowPast] = useState(false);
  const today = easternToday();
  const rows = data.data?.rows ?? [];
  const review = data.data?.review_on ?? "";
  const line = (r: OfficeRow, extra?: ReactNode) => (
    <div className="flex items-start gap-3">
      <Avatar name={r.member_name} department={who(r.member_id)?.department} photo={photoUrl(who(r.member_id) ?? { id: r.member_id, photo: null })} size={44} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-drexel-navy">{r.member_name}{!r.member_active && <span className="text-sm font-normal text-red-800">left the board</span>}<Status s={r.status} /></p>
        <p className="text-slate-700">{what(r)}</p>
        {r.reason && <p className="text-sm text-slate-600">“{r.reason}”</p>}
        <p className="text-xs text-slate-500">{history(r)}</p>
        {extra}
      </div>
    </div>
  );
  const held = rows.filter((r) => r.status === "active" && r.member_active);
  const overdue = (r: OfficeRow) => Boolean(r.review_on && r.review_on < today);
  return (
    <div className="space-y-8">
      <Panel title="Cards, keys and codes">
        <p className="-mt-3 mb-6 max-w-prose text-slate-700">Who can get into GSA spaces, with which card, key or code. Members ask from their own profile. Removing someone from the board moves their access to “Being removed” until the card or key is dealt with.</p>
        {data.error && <Notice>{data.error}</Notice>}
        {data.data && !rows.some((r) => OPEN.includes(r.status)) && <p className="mb-6 rounded-2xl bg-white p-4">No office access is recorded yet. Add what people already hold below, so the list starts complete.</p>}
        <Group title="Requests" note="Ask Drexel for the access, then mark it given." rows={rows.filter((r) => r.status === "requested")}>
          {(r) => line(r, <Actions row={r} review={review} onDone={data.reload} />)}
        </Group>
        <Group title="To take back" note="People who left, or whose access is ending. Ask Drexel to switch it off, or collect the key." rows={rows.filter((r) => r.status === "removing" || (r.status === "active" && !r.member_active))}>
          {(r) => line(r, <Actions row={r} review={review} onDone={data.reload} />)}
        </Group>
        <Group title="Has access" note="Check each one by its review date, usually the end of the board year." rows={held}>
          {(r) => line(r, <>{r.review_on && <p className={`text-sm ${overdue(r) ? "font-semibold text-red-800" : "text-slate-600"}`}>{overdue(r) ? "Review was due" : "Review by"} {day(r.review_on)}</p>}<Actions row={r} review={review} onDone={data.reload} /></>)}
        </Group>
        {rows.some((r) => !OPEN.includes(r.status)) && (
          <div className="mt-8">
            <Button variant="quiet" onClick={() => setShowPast((v) => !v)}>{showPast ? "Hide past records" : "Show past records"}</Button>
            {showPast && <ul className="mt-3 grid gap-2">{rows.filter((r) => !OPEN.includes(r.status)).map((r) => <li key={r.id} className="rounded-2xl bg-white/60 p-3">{line(r)}</li>)}</ul>}
          </div>
        )}
      </Panel>
      {data.data && people.data && <Record people={people.data.members.filter((m) => m.active)} spaces={data.data.spaces} review={review} onDone={data.reload} />}
    </div>
  );
}

/** Admins add access someone already has, or a request made by email or in person. */
function Record({ people, spaces, review, onDone }: { people: Member[]; spaces: string[]; review: string; onDone: () => void }) {
  const act = useAction();
  const [given, setGiven] = useState(true);
  return (
    <Panel title="Add a record">
      {act.error && <Notice>{act.error}</Notice>}
      <form
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          act.run(
            () => api("/office", { method: "POST", body: { member_id: Number(f.get("member_id")), space: f.get("space"), status: given ? "active" : "requested", kind: f.get("kind"), key_number: f.get("key_number") || null, review_on: f.get("review_on") || null, reason: f.get("reason") || null } }),
            () => (form.reset(), onDone()),
          );
        }}
      >
        <Field label="Person"><select name="member_id" required className={inputCls}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Space"><input name="space" required maxLength={80} list="office-spaces" defaultValue={spaces[0]} className={inputCls} /></Field>
        <datalist id="office-spaces">{spaces.map((s) => <option key={s} value={s} />)}</datalist>
        <Field label="Status">
          <select className={inputCls} value={given ? "active" : "requested"} onChange={(e) => setGiven(e.target.value === "active")}>
            <option value="active">Already has access</option>
            <option value="requested">Asked for access</option>
          </select>
        </Field>
        {given ? (
          <>
            <Field label="Given as"><select name="kind" className={inputCls}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Field>
            <Field label="Key or card number (optional)"><input name="key_number" maxLength={40} className={inputCls} /></Field>
            <Field label="Review by"><input name="review_on" type="date" required defaultValue={review} className={inputCls} /></Field>
          </>
        ) : (
          <Field label="Why they need it (optional)" className="sm:col-span-2"><input name="reason" maxLength={500} className={inputCls} /></Field>
        )}
        <div className="flex items-end"><Button type="submit" disabled={act.busy || !people.length}>Add</Button></div>
      </form>
    </Panel>
  );
}

/** On a person's profile: their office access, a way to ask for it, and (for admins) the same actions as the Office page. */
export function OfficeAccess({ person, me }: { person: Member; me: Me }) {
  const admin = me.role === "admin";
  const self = me.id === person.id;
  const data = useLoad(() => api<Loaded>(`/office?member_id=${person.id}`), String(person.id));
  const act = useAction();
  const [asking, setAsking] = useState(false);
  const rows = data.data?.rows ?? [];
  const open = rows.filter((r) => OPEN.includes(r.status));
  return (
    <section>
      <h3 className="text-xl font-semibold text-drexel-navy">Office access</h3>
      {data.error && <Notice>{data.error}</Notice>}
      {act.error && <Notice>{act.error}</Notice>}
      {data.data && !open.length && <p className="text-sm text-slate-600">{self ? "You don't have access to any GSA space recorded." : "No office access recorded."}</p>}
      <ul className="mt-2 divide-y divide-slate-100">
        {open.map((r) => (
          <li key={r.id} className="py-2.5">
            <p className="flex flex-wrap items-center gap-2"><strong>{r.space}</strong><Status s={r.status} /></p>
            <p className="text-sm text-slate-600">{[r.status !== "requested" && KIND_LABEL[r.kind], r.key_number && `no. ${r.key_number}`, r.status === "active" && r.review_on && `review by ${day(r.review_on)}`].filter(Boolean).join(" · ") || history(r)}</p>
            {admin ? (
              <Actions row={r} review={data.data!.review_on} onDone={data.reload} />
            ) : self && r.status === "requested" ? (
              <Button className="mt-1" variant="quiet" disabled={act.busy} onClick={() => act.run(() => api(`/office/${r.id}`, { method: "PATCH", body: { status: "withdrawn" } }), data.reload)}>Withdraw request</Button>
            ) : null}
          </li>
        ))}
      </ul>
      {(self || admin) && Boolean(person.active) && data.data && (asking ? (
        <form
          className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-[1fr_2fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            act.run(() => api("/office", { method: "POST", body: { member_id: person.id, space: f.get("space"), reason: f.get("reason") || null } }), () => (setAsking(false), data.reload()));
          }}
        >
          <Field label="Space"><input name="space" required maxLength={80} list="my-office-spaces" defaultValue={data.data.spaces[0]} className={inputCls} /></Field>
          <datalist id="my-office-spaces">{data.data.spaces.map((s) => <option key={s} value={s} />)}</datalist>
          <Field label={self ? "What you need it for (optional)" : "What it is for (optional)"}><input name="reason" maxLength={500} placeholder="Office hours, storing event supplies…" className={inputCls} /></Field>
          <div className="flex items-end gap-2"><Button type="submit" disabled={act.busy}>Send</Button><Button variant="quiet" onClick={() => setAsking(false)}>Cancel</Button></div>
        </form>
      ) : (
        <Button className="mt-2" variant="quiet" onClick={() => setAsking(true)}>{self ? "Ask for office access" : "Add a request"}</Button>
      ))}
    </section>
  );
}
