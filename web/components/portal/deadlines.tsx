"use client";

import { useState } from "react";
import { api, day, easternToday, type Deadline, type Me } from "./api";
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
      () => api("/deadlines", { method: "POST", body: { title: f.get("title"), category: f.get("category"), due_on: f.get("due_on"), owner_email: f.get("owner_email") || null, notes: f.get("notes") || null } }),
      () => (form.reset(), list.reload()),
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel
        title="Deadlines"
        actions={
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show done
          </label>
        }
      >
        {list.error && <Notice>{list.error}</Notice>}
        {act.error && <Notice>{act.error}</Notice>}
        {list.data && list.data.deadlines.length === 0 && <p className="text-slate-600">No open deadlines.</p>}
        {list.data && list.data.deadlines.length > 0 && (
          <table className="w-full border-collapse">
            <thead>
              <tr><th className={th}>Done</th><th className={th}>Due</th><th className={th}>What</th><th className={th}>Owner</th><th className={th}></th></tr>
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
                      {d.notes && <p className="mt-1 text-slate-600">{d.notes}</p>}
                    </td>
                    <td className={td}>{d.owner_email ?? "—"}</td>
                    <td className={td}>
                      {(me.role === "admin" || d.created_by === me.email) && (
                        <button
                          type="button"
                          className="text-xs text-red-800 underline"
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
          </table>
        )}
      </Panel>
      <Panel title="Add a deadline">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            add(e.currentTarget);
          }}
        >
          <Field label="What"><input name="title" required maxLength={200} className={inputCls} placeholder="Return the SORC card" /></Field>
          <Field label="Category">
            <select name="category" className={inputCls} defaultValue="finance">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Due"><input name="due_on" type="date" required className={inputCls} /></Field>
          <Field label="Owner (email, optional)"><input name="owner_email" type="email" className={inputCls} /></Field>
          <Field label="Notes (optional)"><textarea name="notes" rows={2} maxLength={1000} className={inputCls} /></Field>
          <Button type="submit" disabled={act.busy}>Add</Button>
        </form>
      </Panel>
    </div>
  );
}
