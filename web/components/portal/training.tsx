"use client";

import { api, when, type Me, type Module } from "./api";
import { Button, Field, inputCls, Notice, Panel, td, th, useAction, useLoad } from "./ui";

type Data = {
  modules: Module[];
  completed: { module_id: number; completed_at: string }[];
  matrix: { members: { id: number; name: string; department: string | null }[]; completions: { member_id: number; module_id: number; completed_at: string }[] } | null;
};

export function Training({ me }: { me: Me }) {
  const t = useLoad(() => api<Data>("/training"));
  const act = useAction();
  const done = new Map((t.data?.completed ?? []).map((c) => [c.module_id, c.completed_at]));

  return (
    <div className="space-y-6">
      <Panel title="My training">
        {t.error && <Notice>{t.error}</Notice>}
        {act.error && <Notice>{act.error}</Notice>}
        <ul className="divide-y divide-slate-100">
          {t.data?.modules.map((m) => (
            <li key={m.id} className="flex items-start gap-3 py-3">
              <input
                id={`m-${m.id}`}
                type="checkbox"
                className="mt-1 size-4"
                checked={done.has(m.id)}
                disabled={act.busy}
                onChange={(e) => act.run(() => api(`/training/${m.slug}/complete`, { method: e.target.checked ? "POST" : "DELETE" }), t.reload)}
              />
              <label htmlFor={`m-${m.id}`} className="flex-1">
                <span className="font-semibold text-drexel-navy">{m.title}</span>
                {m.required ? <span className="ml-2 text-xs font-bold text-red-900 uppercase">Required</span> : null}
                {m.description && <span className="block text-sm text-slate-600">{m.description}</span>}
                {done.has(m.id) && <span className="block text-xs text-emerald-800">Done {when(done.get(m.id))}</span>}
              </label>
              {m.url && <a href={m.url} className="text-sm text-drexel-blue underline" target="_blank" rel="noopener noreferrer">Open</a>}
            </li>
          ))}
        </ul>
      </Panel>
      {me.role === "admin" && t.data?.matrix && <Matrix data={t.data} reload={t.reload} />}
    </div>
  );
}

function Matrix({ data, reload }: { data: Data; reload: () => void }) {
  const act = useAction();
  const matrix = data.matrix!;
  const done = new Set(matrix.completions.map((c) => `${c.member_id}:${c.module_id}`));
  const required = data.modules.filter((m) => m.required);
  return (
    <>
      <Panel title="Board training status">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Member</th>
                {data.modules.map((m) => <th key={m.id} className={`${th} min-w-24`} title={m.title}>{m.title.split(" ").slice(0, 3).join(" ")}</th>)}
                <th className={th}>Required done</th>
              </tr>
            </thead>
            <tbody>
              {matrix.members.map((p) => {
                const n = required.filter((m) => done.has(`${p.id}:${m.id}`)).length;
                return (
                  <tr key={p.id}>
                    <td className={td}><strong>{p.name}</strong><br /><span className="text-xs text-slate-600">{p.department ?? "—"}</span></td>
                    {data.modules.map((m) => (
                      <td key={m.id} className={`${td} text-center`}>{done.has(`${p.id}:${m.id}`) ? <span aria-label="done">✓</span> : <span className="text-slate-300" aria-label="not done">·</span>}</td>
                    ))}
                    <td className={`${td} ${n < required.length ? "font-bold text-red-900" : "text-emerald-800"}`}>{n}/{required.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Add a module">
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            act.run(
              () => api("/training", { method: "POST", body: { title: f.get("title"), description: f.get("description") || null, url: f.get("url") || null, required: f.get("required") === "on" } }),
              () => (form.reset(), reload()),
            );
          }}
        >
          <Field label="Title"><input name="title" required maxLength={150} className={inputCls} /></Field>
          <Field label="Link (https, optional)"><input name="url" type="url" className={inputCls} /></Field>
          <Field label="Description (optional)" className="sm:col-span-2"><input name="description" maxLength={500} className={inputCls} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="required" defaultChecked /> Required for every officer</label>
          <div><Button type="submit" disabled={act.busy}>Add module</Button></div>
          {act.error && <div className="sm:col-span-2"><Notice>{act.error}</Notice></div>}
        </form>
      </Panel>
    </>
  );
}
