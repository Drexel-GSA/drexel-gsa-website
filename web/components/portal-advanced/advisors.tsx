"use client";

import { useState } from "react";
import { api, easternToday, type Grant, type Me, type Member } from "./api";
import { ASKS, draft, HEADER, rosterRows, suggest, type Advisor, type AskPerson } from "./ask-rules";
import { Icon } from "./icons";
import type { OfficeRow } from "./office-rules";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";
import { workbook } from "./xlsx";

/** Admins only: the staff and faculty the board works with, and what each one handles. */
export function Advisors() {
  const data = useLoad(() => api<{ advisors: Advisor[] }>("/advisors"));
  const act = useAction();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const advisors = data.data?.advisors ?? [];
  const form = (a: Advisor | null) => (
    <form
      className="grid gap-3 rounded-2xl bg-white p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).trim() || null]));
        act.run(() => (a ? api(`/advisors/${a.id}`, { method: "PATCH", body: f }) : api("/advisors", { method: "POST", body: f })), () => (setEditing(null), data.reload()));
      }}
    >
      <Field label="Name"><input name="name" required maxLength={100} defaultValue={a?.name} className={inputCls} /></Field>
      <Field label="Title (optional)"><input name="title" maxLength={120} defaultValue={a?.title ?? ""} placeholder="Associate Director, Graduate Student Life" className={inputCls} /></Field>
      <Field label="Email (optional)"><input name="email" type="email" maxLength={254} defaultValue={a?.email ?? ""} className={inputCls} /></Field>
      <Field label="Phone (optional)"><input name="phone" maxLength={30} defaultValue={a?.phone ?? ""} className={inputCls} /></Field>
      <Field label="Office (optional)"><input name="office" maxLength={120} defaultValue={a?.office ?? ""} className={inputCls} /></Field>
      <Field label="Handles (optional)"><input name="handles" maxLength={300} defaultValue={a?.handles ?? ""} placeholder="Office access, DragonLink, Roster" className={inputCls} /></Field>
      <Field label="Notes (optional)" className="sm:col-span-2"><textarea name="notes" rows={2} maxLength={1000} defaultValue={a?.notes ?? ""} className={inputCls} /></Field>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={act.busy}>Save</Button><Button variant="quiet" onClick={() => setEditing(null)}>Cancel</Button></div>
    </form>
  );
  return (
    <Panel title="Who advises the GSA" actions={editing !== "new" ? <Button variant="quiet" className="gap-2" onClick={() => setEditing("new")}><Icon name="plus" />Add an advisor</Button> : undefined}>
      <p className="-mt-3 mb-5 max-w-prose text-slate-700">Staff and faculty the board works with. Only portal admins see this list, and being on it gives no sign-in. “Handles” decides who is suggested for each request below.</p>
      {data.error && <Notice>{data.error}</Notice>}
      {act.error && <Notice>{act.error}</Notice>}
      {editing === "new" && <div className="mb-4">{form(null)}</div>}
      {data.data && !advisors.length && editing !== "new" && <p className="rounded-2xl bg-white p-4">No advisors yet. Add the people you write to for office access, DragonLink and the roster.</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {advisors.map((a) => (
          <li key={a.id} className={editing === a.id ? "md:col-span-2" : ""}>
            {editing === a.id ? form(a) : (
              <div className={`h-full rounded-2xl bg-white/80 p-4 ring-1 ring-slate-200 ${a.active ? "" : "opacity-60"}`}>
                <p className="font-semibold text-drexel-navy">{a.name}{!a.active && <span className="ml-2 text-sm font-normal text-slate-600">no longer advising</span>}</p>
                {a.title && <p className="text-slate-700">{a.title}</p>}
                <p className="mt-1 text-sm text-slate-700">{[a.email && <a key="e" className="underline underline-offset-4" href={`mailto:${a.email}`}>{a.email}</a>, a.phone, a.office].filter(Boolean).flatMap((x, i) => (i ? [" · ", x] : [x]))}</p>
                {a.handles && <p className="mt-2 flex flex-wrap gap-1.5">{a.handles.split(",").map((h) => h.trim()).filter(Boolean).map((h) => <span key={h} className="rounded-full bg-[#e6eef7] px-2.5 py-0.5 text-sm font-semibold text-drexel-navy">{h}</span>)}</p>}
                {a.notes && <p className="mt-2 text-sm whitespace-pre-line text-slate-600">{a.notes}</p>}
                <div className="mt-3 flex gap-2">
                  <Button variant="quiet" className="min-h-9 px-3 text-sm" onClick={() => setEditing(a.id)}>Edit</Button>
                  <Button variant="quiet" className="min-h-9 px-3 text-sm" disabled={act.busy} onClick={() => act.run(() => api(`/advisors/${a.id}`, { method: "PATCH", body: { active: !a.active } }), data.reload)}>{a.active ? "No longer advising" : "Advising again"}</Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

type Loaded = { people: AskPerson[]; advisors: Advisor[] };

/** Builds a roster spreadsheet and an email draft for one request. Nothing is sent: you attach the file and send it yourself. */
export function SendToAdvisor({ me }: { me: Me }) {
  const data = useLoad<Loaded>(async () => {
    const [m, office, access, advisors] = await Promise.all([
      api<{ members: (Member & { email: string })[] }>("/members"),
      api<{ rows: OfficeRow[] }>("/office"),
      api<{ grants: Grant[] }>("/access?open=1"),
      api<{ advisors: Advisor[] }>("/advisors"),
    ]);
    const people = m.members.map((p): AskPerson => {
      const o = office.rows.find((r) => r.member_id === p.id && ["requested", "active", "removing"].includes(r.status));
      return {
        id: p.id, name: p.name, email: p.email, title: p.title, department: p.department, college: p.college, level: p.level, graduation: p.graduation, active: p.active,
        office: o ? { space: o.space, status: o.status, reason: o.reason } : null,
        systems: access.grants.filter((g) => g.member_id === p.id).map((g) => g.system),
      };
    });
    return { people, advisors: advisors.advisors };
  });
  const [askId, setAskId] = useState(ASKS[0].id);
  const [advisorId, setAdvisorId] = useState<number | null>(null);
  const [edited, setEdited] = useState<{ key: string; subject: string; body: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const ask = ASKS.find((a) => a.id === askId)!;
  const choices = data.data ? suggest(ask, data.data.advisors) : [];
  const advisor = choices.find((a) => a.id === advisorId) ?? choices[0] ?? null;
  const people = data.data?.people ?? [];
  const made = draft(ask, people, advisor, me);
  const key = `${ask.id}:${advisor?.id ?? ""}`;
  const text = edited?.key === key ? edited : { key, subject: made.subject, body: made.body };
  const { rows, flagged } = rosterRows(ask, people);

  const download = () => {
    const bytes = workbook(ask.title, HEADER, rows, { highlight: (i) => i < flagged, widths: [34, 26, 32, 20, 26, 44, 10, 18, 26, 14] });
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `GSA ${ask.title} ${easternToday()}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const mailto = `mailto:${encodeURIComponent(advisor?.email ?? "")}?subject=${encodeURIComponent(text.subject)}&body=${encodeURIComponent(text.body)}`;

  return (
    <Panel title="Draft the request">
      <p className="-mt-3 mb-5 max-w-prose text-slate-700">Pick what you are asking for. You get the board roster as an Excel file, with the people it is about at the top, and an email to check and send. Nothing is sent from the portal, and the file holds no private details.</p>
      {data.error && <Notice>{data.error}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Request">
          <select className={inputCls} value={askId} onChange={(e) => (setAskId(e.target.value), setCopied(false))}>{ASKS.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select>
        </Field>
        <Field label="Advisor">
          <select className={inputCls} value={advisor?.id ?? ""} onChange={(e) => setAdvisorId(Number(e.target.value) || null)} disabled={!choices.length}>
            {!choices.length && <option value="">Add advisors on this page first</option>}
            {choices.map((a) => <option key={a.id} value={a.id}>{a.name}{a.handles?.toLowerCase().includes(ask.topic) ? ` (handles ${ask.topic})` : ""}</option>)}
          </select>
        </Field>
      </div>
      {data.data && (
        <>
          <p className="mt-5 text-lg text-drexel-navy">
            <strong>{ask.id === "roster" ? `${rows.length} people` : flagged ? `${flagged} ${flagged === 1 ? "person needs" : "people need"} this` : "No one needs this right now"}</strong>
            {ask.id !== "roster" && <span className="text-slate-600">, out of {rows.length} on the sheet.</span>}
          </p>
          <div className="mt-4 grid gap-3">
            <Field label="To"><input readOnly value={advisor?.email ?? ""} placeholder="No email saved for this advisor" className={inputCls} /></Field>
            <Field label="Subject"><input value={text.subject} onChange={(e) => setEdited({ ...text, subject: e.target.value })} className={inputCls} /></Field>
            <Field label="Message"><textarea rows={14} value={text.body} onChange={(e) => setEdited({ ...text, body: e.target.value })} className={`${inputCls} font-[inherit] leading-relaxed`} /></Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button className="gap-2" onClick={download}><Icon name="receipt" />Download Excel</Button>
            <a className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#e6eef7] px-5 text-[0.95rem] font-semibold text-drexel-navy hover:bg-[#d3e1f0]" href={mailto}>Open in email<Icon name="out" /></a>
            <Button variant="quiet" onClick={() => navigator.clipboard.writeText(`Subject: ${text.subject}\n\n${text.body}`).then(() => setCopied(true))}>{copied ? "Copied" : "Copy email"}</Button>
          </div>
          <p className="mt-3 text-sm text-slate-600">“Open in email” starts a draft in your email app. Attach the Excel file before you send it.</p>
        </>
      )}
    </Panel>
  );
}
