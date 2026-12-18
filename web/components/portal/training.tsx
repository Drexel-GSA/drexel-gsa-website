"use client";

import { useState } from "react";
import { api, day, easternToday, when, type Me, type Module, type TrainingData } from "./api";
import { Icon } from "./icons";
import { Ring } from "./look";
import { Cover } from "./training-art";
import { Builder } from "./training-builder";
import { Player } from "./training-player";
import { CATEGORIES, forDepartment } from "./training-rules";
import { Button, Field, inputCls, Notice, Panel, td, th, useAction, useLoad } from "./ui";

type Data = TrainingData & { completed: { module_id: number; completed_at: string }[] };
type Open = { kind: "play"; slug: string; draft?: boolean } | { kind: "build"; slug: string } | null;

export function Training({ me }: { me: Me }) {
  const t = useLoad(() => api<Data>("/training"));
  const [open, setOpen] = useState<Open>(null);
  const admin = me.role === "admin";
  const done = new Map((t.data?.completed ?? []).map((c) => [c.module_id, c.completed_at]));
  const live = (t.data?.modules ?? []).filter((m) => m.published !== false);
  const mine = live.filter((m) => m.for_me !== false);
  const others = live.filter((m) => m.for_me === false);
  const left = mine.filter((m) => m.required && !done.has(m.id)).length;

  return (
    <div className="space-y-6">
      {t.error && <Notice>{t.error}</Notice>}
      {admin && t.data?.matrix && <BoardProgress data={t.data} />}

      <Panel title="Your training">
        {t.data && (
          <p className="-mt-1 mb-5 text-lg text-slate-700">
            {left ? `${left} required ${left === 1 ? "training is" : "trainings are"} left for you.` : mine.some((m) => m.required) ? "You've finished all your required training." : "Nothing is required of you yet."}
          </p>
        )}
        {!t.data && !t.error && <p role="status" className="text-slate-600">Loading training…</p>}
        <div className="space-y-9">
          {groups(mine).map((g) => {
            const finished = g.items.filter((m) => done.has(m.id)).length;
            return (
              <section key={g.key} aria-labelledby={`cat-${g.key}`}>
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div>
                    <h3 id={`cat-${g.key}`} className="text-xl font-semibold text-drexel-navy">{g.label}</h3>
                    {g.blurb && <p className="text-slate-600">{g.blurb}</p>}
                  </div>
                  {groups(mine).length > 1 && <p className="text-sm font-semibold text-slate-600">{finished} of {g.items.length} done</p>}
                </div>
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {g.items.map((m) => <Card key={m.id} m={m} doneAt={done.get(m.id)} onOpen={() => setOpen({ kind: "play", slug: m.slug })} />)}
                </ul>
              </section>
            );
          })}
        </div>
        {others.length > 0 && (
          <details className="mt-6">
            <summary className="cursor-pointer font-semibold text-drexel-navy">Training for other departments ({others.length})</summary>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {others.map((m) => <Card key={m.id} m={m} doneAt={done.get(m.id)} onOpen={() => setOpen({ kind: "play", slug: m.slug })} />)}
            </ul>
          </details>
        )}
      </Panel>

      {admin && t.data && <Build data={t.data} onBuild={(slug) => setOpen({ kind: "build", slug })} onPreview={(slug, draft) => setOpen({ kind: "play", slug, draft })} reload={t.reload} />}
      {admin && t.data?.matrix && <Matrix data={t.data} />}

      {open?.kind === "play" && <Player slug={open.slug} draft={open.draft} onClose={() => setOpen(null)} onDone={t.reload} />}
      {open?.kind === "build" && <Builder slug={open.slug} filesOn={Boolean(t.data?.files)} onClose={() => (setOpen(null), t.reload())} onChanged={t.reload} />}
    </div>
  );
}

/** Training sorted into its categories, in the order the board meets them. Uncategorised training comes last. */
function groups(list: Module[]) {
  const known = CATEGORIES.map((c) => ({ key: c.key as string, label: c.label as string, blurb: c.blurb as string | null, items: list.filter((m) => m.category === c.key) }));
  const rest = list.filter((m) => !CATEGORIES.some((c) => c.key === m.category));
  const all = [...known, { key: "other", label: known.some((g) => g.items.length) ? "Other training" : "Training", blurb: null, items: rest }];
  return all.filter((g) => g.items.length);
}

function Card({ m, doneAt, onOpen }: { m: Module; doneAt?: string; onOpen: () => void }) {
  const due = m.my_due ?? m.due_on;
  const overdue = !doneAt && due && due < easternToday();
  return (
    <li className={`group flex flex-col overflow-hidden rounded-3xl ring-1 transition hover:-translate-y-0.5 hover:shadow-md ${doneAt ? "bg-emerald-50/60 ring-emerald-200" : "bg-white ring-slate-200"}`}>
      <button type="button" onClick={onOpen} tabIndex={-1} aria-hidden="true" className="relative block">
        <Cover m={m} className="aspect-[2/1] w-full transition-transform duration-500 group-hover:scale-[1.03]" />
        {doneAt && <span className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-drexel-gold text-drexel-navy shadow-md ring-3 ring-white"><Icon name="check" className="size-5" /></span>}
      </button>
      <div className="flex flex-1 flex-col p-5">
      <div className="flex flex-wrap gap-2 text-sm font-semibold">
        {m.required ? <span className="rounded-full bg-drexel-navy px-3 py-0.5 text-white">Required</span> : <span className="rounded-full bg-slate-100 px-3 py-0.5 text-slate-700">Optional</span>}
        {m.minutes ? <span className="rounded-full bg-slate-100 px-3 py-0.5 text-slate-700">{m.minutes} min</span> : null}
        {m.quiz ? <span className="rounded-full bg-drexel-gold/30 px-3 py-0.5 text-drexel-navy">Quiz</span> : null}
      </div>
      <h3 className="mt-3 text-xl font-semibold text-drexel-navy">{m.title}</h3>
      {m.description && <p className="mt-1 text-slate-700">{m.description}</p>}
      <div className="mt-auto pt-4">
        {doneAt ? (
          <p className="flex items-center gap-1.5 font-semibold text-emerald-800"><Icon name="check" className="size-4" />Done {when(doneAt)}</p>
        ) : due ? (
          <p className={overdue ? "font-semibold text-red-800" : "text-slate-600"}>{overdue ? "Was due" : "Due"} {day(due)}</p>
        ) : null}
        {!m.lesson && !m.url && <p className="text-sm text-slate-600">No lesson added yet.</p>}
        <Button variant={doneAt ? "quiet" : "primary"} className="mt-3" onClick={onOpen}>{doneAt ? "Go through again" : m.lesson ? "Start" : "Open"}</Button>
      </div>
      </div>
    </li>
  );
}

/** The board at a glance: how many people have finished the required training that applies to them. */
function BoardProgress({ data }: { data: Data }) {
  const matrix = data.matrix!;
  const done = new Set(matrix.completions.map((c) => `${c.member_id}:${c.module_id}`));
  const required = data.modules.filter((m) => m.required && m.published !== false);
  const finished = matrix.members.filter((p) => required.every((m) => !forDepartment(m.departments ?? null, p.department) || done.has(`${p.id}:${m.id}`))).length;
  const total = matrix.members.length;
  return (
    <section className="flex items-center gap-5 rounded-3xl bg-drexel-navy p-6 text-white sm:p-7">
      <div className="relative grid place-items-center text-drexel-gold">
        <Ring value={total ? finished / total : 0} size={84} width={9} />
        <span className="absolute text-lg font-semibold text-white">{total ? Math.round((100 * finished) / total) : 0}%</span>
      </div>
      <div>
        <p className="text-2xl font-semibold">{finished} of {total} board members are fully trained</p>
        <p className="text-white/80">Counting only the required training for each person’s department. A seal shows on their face on the Team page.</p>
      </div>
    </section>
  );
}

function Build({ data, onBuild, onPreview, reload }: { data: Data; onBuild: (slug: string) => void; onPreview: (slug: string, draft?: boolean) => void; reload: () => void }) {
  const act = useAction();
  const [adding, setAdding] = useState(false);
  const rank = (m: Module) => { const i = CATEGORIES.findIndex((c) => c.key === m.category); return i < 0 ? CATEGORIES.length : i; };
  const all = [...data.modules].sort((a, b) => Number(a.published !== false) - Number(b.published !== false) || rank(a) - rank(b) || (a.sort ?? 0) - (b.sort ?? 0));
  return (
    <Panel title="Build training" actions={!adding ? <Button variant="quiet" className="gap-2" onClick={() => setAdding(true)}><Icon name="plus" />New training</Button> : undefined}>
      <p className="-mt-1 mb-5 max-w-prose text-slate-700">
        Lessons are made of blocks: text, videos, files, quiz questions, scenarios, flashcards and notes from predecessors. Changes stay a draft until you publish them.
        {!data.files && " Pictures and file uploads need file storage, which isn't switched on here yet."}
      </p>
      {act.error && <Notice>{act.error}</Notice>}
      {adding && (
        <form
          className="mb-6 flex flex-wrap items-end gap-3 rounded-3xl bg-white p-5 ring-1 ring-slate-200"
          onSubmit={(e) => {
            e.preventDefault();
            const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
            act.run(() => api<{ module: { slug: string } }>("/training", { method: "POST", body: { title, required: false } }), (r) => (setAdding(false), reload(), onBuild(r.module.slug)));
          }}
        >
          <Field label="Title of the new training" className="min-w-0 flex-1 basis-72"><input name="title" required maxLength={150} autoFocus placeholder="For example: Running a GSA event" className={inputCls} /></Field>
          <Button type="submit" disabled={act.busy}>Start building</Button>
          <Button variant="quiet" onClick={() => setAdding(false)}>Cancel</Button>
        </form>
      )}
      <ul className="divide-y divide-slate-200 rounded-3xl bg-white ring-1 ring-slate-200">
        {all.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
            <div className="min-w-0 flex-1 basis-64">
              <p className="font-semibold text-drexel-navy">{m.title}</p>
              <p className="text-sm text-slate-600">
                {m.published === false ? <span className="font-semibold text-amber-800">Draft</span> : m.unpublished_changes ? <span className="font-semibold text-amber-800">Published, with unpublished changes</span> : "Published"}
                {m.category ? ` · ${CATEGORIES.find((c) => c.key === m.category)?.label ?? m.category}` : ""}
                {m.departments ? ` · ${m.departments.split(",").join(", ")}` : " · Whole board"}
                {m.required ? " · Required" : ""}
                {m.quiz ? ` · ${m.quiz} quiz ${m.quiz === 1 ? "question" : "questions"}` : ""}
                {!m.lesson && m.url ? " · Outside link" : ""}
              </p>
            </div>
            <Button variant="quiet" onClick={() => onBuild(m.slug)}>Edit</Button>
            {m.published === false || m.unpublished_changes ? (
              <Button variant="quiet" onClick={() => onPreview(m.slug, true)}>Try it</Button>
            ) : (
              <Button variant="quiet" onClick={() => onPreview(m.slug)}>Open</Button>
            )}
            <Button variant="quiet" disabled={act.busy} onClick={() => act.run(() => api<{ module: { slug: string } }>(`/training/${m.slug}/copy`, { method: "POST" }), (r) => (reload(), onBuild(r.module.slug)))}>Copy</Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Matrix({ data }: { data: Data }) {
  const matrix = data.matrix!;
  const done = new Set(matrix.completions.map((c) => `${c.member_id}:${c.module_id}`));
  const live = data.modules.filter((m) => m.published !== false);
  const required = live.filter((m) => m.required);
  return (
    <Panel title="Whole board">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Member</th>
              {live.map((m) => <th key={m.id} className={`${th} min-w-24`} title={m.title}>{m.title}</th>)}
              <th className={th}>Required done</th>
            </tr>
          </thead>
          <tbody>
            {matrix.members.map((p) => {
              const theirs = required.filter((m) => forDepartment(m.departments ?? null, p.department));
              const n = theirs.filter((m) => done.has(`${p.id}:${m.id}`)).length;
              return (
                <tr key={p.id}>
                  <td className={td}><strong>{p.name}</strong><br /><span className="text-xs text-slate-600">{p.department ?? "—"}</span></td>
                  {live.map((m) => (
                    <td key={m.id} className={`${td} text-center`}>
                      {!forDepartment(m.departments ?? null, p.department) ? <span className="text-slate-300" aria-label="not for them">–</span> : done.has(`${p.id}:${m.id}`) ? <span aria-label="done" className="font-bold text-emerald-700">✓</span> : <span className="text-slate-400" aria-label="not done">·</span>}
                    </td>
                  ))}
                  <td className={`${td} ${n < theirs.length ? "font-bold text-red-900" : "text-emerald-800"}`}>{n}/{theirs.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
