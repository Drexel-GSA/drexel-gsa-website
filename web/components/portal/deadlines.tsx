"use client";

import { useState } from "react";
import { api, day, DEPARTMENTS, easternToday, type Deadline, type Me } from "./api";
import { hue } from "./look";
import { Button, Chip, Field, inputCls, Notice, Panel, td, th, useAction, useLoad } from "./ui";

const CATEGORIES = ["finance", "events", "governance", "comms", "other"] as const;

export function Deadlines({ me }: { me: Me }) {
  const [showDone, setShowDone] = useState(false);
  const list = useLoad(() => api<{ deadlines: Deadline[] }>(`/deadlines${showDone ? "?include_done=1" : ""}`), String(showDone));
  const act = useAction();
  const today = easternToday();

  const add = (form: HTMLFormElement) => {
    const f = new FormData(form);
    act.run(
      () => api("/deadlines", { method: "POST", body: { title: f.get("title"), category: f.get("category"), department: f.get("department") || null, due_on: f.get("due_on"), owner_email: f.get("owner_email") || null, notes: f.get("notes") || null } }),
      () => (form.reset(), list.reload()),
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel
        title="All dates"
        actions={
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show done
          </label>
        }
      >
        {list.error && <Notice>{list.error}</Notice>}
        {act.error && <Notice>{act.error}</Notice>}
        {list.data && list.data.deadlines.length === 0 && <p className="text-slate-600">No dates yet.</p>}
        {list.data && list.data.deadlines.length > 0 && (
          <div className="overflow-x-auto"><table className="w-full border-collapse">
            <thead>
              <tr><th className={th}>Done</th><th className={th}>Date</th><th className={th}>What</th><th className={th}>Owner</th><th className={th}></th></tr>
            </thead>
            <tbody>
              {list.data.deadlines.map((d) => {
                const overdue = !d.done_at && d.due_on < today;
                return (
                  <tr key={d.id} className={d.done_at ? "text-slate-500" : ""}>
                    <td className={td}>
                      <input
                        type="checkbox"
                        aria-label={`Mark "${d.title}" ${d.done_at ? "not done" : "done"}`}
                        checked={Boolean(d.done_at)}
                        disabled={act.busy}
                        onChange={(e) => act.run(() => api(`/deadlines/${d.id}`, { method: "PATCH", body: { done: e.target.checked } }), list.reload)}
                      />
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{day(d.due_on)} {overdue && <Chip value="overdue" />}</td>
                    <td className={td}>
                      <span className={d.done_at ? "line-through" : "font-semibold"}>{d.title}</span> <Chip value={d.category} />
                      {d.department && <span className="mt-1 flex items-center gap-2 text-slate-700"><span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: hue(d.department).deep }} />{d.department}</span>}
                      {d.notes && <p className="mt-1 text-slate-600">{d.notes}</p>}
                    </td>
                    <td className={td}>{d.owner_email ?? "—"}</td>
                    <td className={td}>
                      {(me.role === "admin" || d.created_by === me.email) && (
                        <button
                          type="button"
                          className="min-h-11 -translate-y-2.5 text-sm font-semibold text-red-800 hover:underline"
                          onClick={() => confirm(`Delete "${d.title}"?`) && act.run(() => api(`/deadlines/${d.id}`, { method: "DELETE" }), list.reload)}
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </Panel>
      <Panel title="Add a date">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            add(e.currentTarget);
          }}
        >
          <Field label="What"><input id="new-date-title" name="title" required maxLength={200} className={inputCls} placeholder="Return the SORC card" /></Field>
          <Field label="Category">
            <select name="category" className={`${inputCls} capitalize`} defaultValue="finance">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Department (optional)">
            <select name="department" className={inputCls} defaultValue="">
              <option value="">Whole board</option>
              {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="Date"><input name="due_on" type="date" required className={inputCls} /></Field>
          <Field label="Owner (email, optional)"><input name="owner_email" type="email" className={inputCls} /></Field>
          <Field label="Notes (optional)"><textarea name="notes" rows={2} maxLength={1000} className={inputCls} /></Field>
          <Button type="submit" disabled={act.busy}>Add</Button>
        </form>
      </Panel>
    </div>
  );
}

