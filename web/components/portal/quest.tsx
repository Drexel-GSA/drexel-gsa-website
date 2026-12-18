"use client";

import { useState } from "react";
import { api } from "./api";
import { Icon } from "./icons";
import { Button, Notice, Sheet, useAction, useLoad } from "./ui";

type Level = { title: string; lesson: string[]; question: string; options: string[] };
type Quest = { slug: string; title: string; summary: string; source?: { label: string; url: string }; levels: Level[] };
type Answer = { correct: boolean; why?: string | null; passed: number; finished?: boolean };

/** One lesson line: "- " lines become a list, the rest are paragraphs. */
function Lesson({ lines }: { lines: string[] }) {
  const blocks: (string | string[])[] = [];
  for (const l of lines) {
    if (l.startsWith("- ")) {
      const last = blocks[blocks.length - 1];
      if (Array.isArray(last)) last.push(l.slice(2));
      else blocks.push([l.slice(2)]);
    } else blocks.push(l);
  }
  return (
    <div className="space-y-3 text-[1.05rem] leading-relaxed text-slate-800">
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <ul key={i} className="list-disc space-y-1 pl-6">{b.map((x) => <li key={x}>{x}</li>)}</ul>
        ) : (
          <p key={i} className={b.startsWith("Confirm with") ? "rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950" : ""}>{b}</p>
        ),
      )}
    </div>
  );
}

export function QuestSheet({ slug, onClose }: { slug: string; onClose: () => void }) {
  const { data, error } = useLoad(() => api<{ quest: Quest; passed: number }>(`/training/${slug}/quest`), slug);
  const [passed, setPassed] = useState<number | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [result, setResult] = useState<Answer | null>(null);
  const act = useAction();

  if (error) return <Sheet label="Training" onClose={onClose}><div className="p-8"><Notice>{error}</Notice></div></Sheet>;
  if (!data) return <Sheet label="Training" onClose={onClose}><p role="status" className="p-8">Loading…</p></Sheet>;
  const q = data.quest;
  const done = passed ?? data.passed;
  const level = at ?? Math.min(done, q.levels.length - 1);
  const L = q.levels[level];
  const finished = done >= q.levels.length;

  const submit = () =>
    choice !== null &&
    act.run(async () => {
      const r = await api<Answer>(`/training/${slug}/quest`, { method: "POST", body: { level, choice } });
      setResult(r);
      setPassed(r.passed);
    });
  const goTo = (i: number) => {
    setAt(i);
    setChoice(null);
    setResult(null);
  };

  return (
    <Sheet label={q.title} onClose={onClose}>
      <div className="mx-auto max-w-3xl p-6 sm:p-10">
        <p className="text-sm font-semibold tracking-wide text-drexel-blue uppercase">Training quest</p>
        <h2 className="mt-1 text-3xl font-semibold text-drexel-navy">{q.title}</h2>
        <p className="mt-2 text-slate-700">{q.summary}</p>

        {/* Level map: done levels show a badge, the next one is open, later ones are locked. */}
        <ol className="mt-6 flex flex-wrap gap-2" aria-label="Levels">
          {q.levels.map((l, i) => {
            const state = i < done ? "done" : i === done ? "open" : "locked";
            return (
              <li key={l.title}>
                <button
                  type="button"
                  disabled={state === "locked"}
                  aria-current={i === level ? "step" : undefined}
                  title={l.title}
                  onClick={() => goTo(i)}
                  className={`grid size-12 place-items-center rounded-2xl text-lg font-bold transition ${
                    state === "done" ? "bg-emerald-600 text-white" : state === "open" ? "bg-drexel-gold text-drexel-navy" : "bg-slate-200 text-slate-400"
                  } ${i === level ? "ring-4 ring-drexel-blue/40" : ""}`}
                >
                  {state === "done" ? <Icon name="check" /> : i + 1}
                  <span className="sr-only">{l.title} ({state})</span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={q.levels.length} aria-valuenow={done} aria-label="Progress">
          <div className="h-full rounded-full bg-emerald-600 transition-all duration-500" style={{ width: `${(done / q.levels.length) * 100}%` }} />
        </div>
        <p className="mt-1 text-sm text-slate-600">{done} of {q.levels.length} levels passed</p>

        {finished && at === null ? (
          <div className="mt-8 rounded-3xl bg-emerald-50 p-8 text-center">
            <p className="text-5xl" aria-hidden="true">🏅</p>
            <h3 className="mt-3 text-2xl font-semibold text-emerald-900">Quest complete</h3>
            <p className="mt-2 text-emerald-900">It&apos;s marked done in your training. You can replay any level from the map above.</p>
            <Button className="mt-5" onClick={onClose}>Back to training</Button>
          </div>
        ) : (
          <article className="mt-8 space-y-6">
            <h3 className="text-2xl font-semibold text-drexel-navy">Level {level + 1}: {L.title}</h3>
            <Lesson lines={L.lesson} />
            <fieldset className="rounded-3xl bg-[#f2f5f9] p-5 sm:p-6">
              <legend className="sr-only">Checkpoint</legend>
              <p className="font-semibold text-drexel-navy">Checkpoint: {L.question}</p>
              <div className="mt-4 space-y-2">
                {L.options.map((o, i) => (
                  <label key={o} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-2 bg-white px-4 py-2 ${choice === i ? "border-drexel-blue" : "border-transparent"}`}>
                    <input type="radio" name="answer" className="size-5" checked={choice === i} onChange={() => { setChoice(i); setResult(null); }} />
                    {o}
                  </label>
                ))}
              </div>
              {result && (
                <p role="status" className={`mt-4 rounded-2xl px-4 py-3 ${result.correct ? "bg-emerald-100 text-emerald-950" : "bg-amber-100 text-amber-950"}`}>
                  {result.correct ? <><strong>Correct.</strong> {result.why}</> : <><strong>Not quite.</strong> Reread the lesson above and try again.</>}
                </p>
              )}
              {act.error && <div className="mt-4"><Notice>{act.error}</Notice></div>}
              <div className="mt-5 flex flex-wrap gap-3">
                {!result?.correct && <Button disabled={choice === null || act.busy} onClick={submit}>Check answer</Button>}
                {result?.correct && level < q.levels.length - 1 && <Button onClick={() => goTo(level + 1)}>Next level</Button>}
                {result?.correct && level === q.levels.length - 1 && <Button onClick={() => { setChoice(null); setResult(null); setAt(null); }}>Finish</Button>}
              </div>
            </fieldset>
            {q.source && <p className="text-sm text-slate-600">Source: <a className="text-drexel-blue underline" href={q.source.url} target="_blank" rel="noopener noreferrer">{q.source.label}</a></p>}
          </article>
        )}
      </div>
    </Sheet>
  );
}
