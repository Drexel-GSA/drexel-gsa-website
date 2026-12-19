"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { api, day, when, type Module } from "./api";
import { Icon } from "./icons";
import { Ring } from "./look";
import { Cover } from "./training-art";
import { grade, TONES, toSteps, videoEmbed, type Block, type Graded, type Learner, type Tone } from "./training-rules";
import { Notice, Sheet, useAction, useLoad } from "./ui";

type FileInfo = { id: number; name: string; type: string; size: number };
type LessonModule = Module & { pass_score: number; cover?: number | null };
/** Where someone is in a lesson. Saved as they go, so they can pick up where they left off. */
type Saved = { at: number; answers: Record<string, number[]>; checked: Record<string, Graded>; firstTry: Record<string, boolean>; ticked: string[] };
type Lesson = { module: LessonModule; blocks: Learner[]; files: FileInfo[]; completed_at: string | null; attempts: { score: number; passed: number; at: string }[]; progress?: Saved | null };

/** Tries of a draft ("Try it" and Preview) are kept in this browser only; real progress is kept by the portal. */
const tryKey = (slug: string) => `gsa-try:${slug}`;
function readTry(slug: string): Saved | null {
  try {
    const v = JSON.parse(localStorage.getItem(tryKey(slug)) ?? "null") as Saved | null;
    return v && Number.isInteger(v.at) ? v : null;
  } catch {
    return null;
  }
}
type Result = { results: Graded[]; score: number; passed: boolean; pass_score: number };
type Quiz = Extract<Learner, { type: "quiz" }>;

/** A lesson, one step at a time. In preview, an admin sees the draft as the board will, and nothing is saved. */
export function Player({ slug, preview, draft, onClose, onDone }: {
  slug: string;
  preview?: { module: LessonModule; blocks: Block[]; files: FileInfo[] };
  /** Admins: try the saved draft as the board will see it. */
  draft?: boolean;
  onClose: () => void;
  onDone?: () => void;
}) {
  const [fromDraft, setFromDraft] = useState<{ blocks: Block[] } | undefined>(undefined);
  const lesson = useLoad<Lesson>(async () => {
    if (preview) return { module: preview.module, blocks: preview.blocks as Learner[], files: preview.files, completed_at: null, attempts: [] };
    if (draft) {
      const d = await api<{ module: LessonModule; draft: Block[]; files: FileInfo[] }>(`/training/${slug}?edit=1`);
      setFromDraft({ blocks: d.draft });
      return { module: d.module, blocks: d.draft as Learner[], files: d.files, completed_at: null, attempts: [] };
    }
    return api<Lesson>(`/training/${slug}`);
  }, slug);
  return (
    <Sheet label={lesson.data?.module.title ?? "Training"} onClose={onClose}>
      {lesson.error && <div className="p-8"><Notice>{lesson.error}</Notice></div>}
      {!lesson.data && !lesson.error && <p role="status" className="p-8 text-slate-600">Opening the training…</p>}
      {lesson.data && <Run lesson={lesson.data} preview={preview ?? fromDraft} onClose={onClose} reload={() => (lesson.reload(), onDone?.())} />}
    </Sheet>
  );
}

function Run({ lesson, preview, onClose, reload }: { lesson: Lesson; preview?: { blocks: Block[] }; onClose: () => void; reload: () => void }) {
  const { module: m, blocks, files } = lesson;
  const steps = useMemo(() => toSteps(blocks), [blocks]);
  // -1 is the cover, steps.length is the finish line.
  const [saved, setSaved] = useState<Saved | null>(() => {
    const s = preview ? readTry(m.slug) : (lesson.progress ?? null);
    return s && s.at >= 0 && !lesson.completed_at ? { ...s, at: Math.min(s.at, Math.max(0, steps.length - 1)) } : null;
  });
  const [at, setAt] = useState(-1);
  const [dir, setDir] = useState<1 | -1>(1);
  const [answers, setAnswers] = useState<Record<string, number[]>>(saved?.answers ?? {});
  const [checked, setChecked] = useState<Record<string, Graded>>(saved?.checked ?? {});
  const [firstTry, setFirstTry] = useState<Record<string, boolean>>(saved?.firstTry ?? {});
  const [ticked, setTicked] = useState<Set<string>>(new Set(saved?.ticked ?? []));
  const [result, setResult] = useState<Result | null>(null);
  const act = useAction();
  const top = useRef<HTMLDivElement>(null);
  const questions = blocks.filter((b): b is Quiz => b.type === "quiz");
  const tasks = blocks.filter((b) => b.type === "task");
  const step = at >= 0 && at < steps.length ? steps[at] : null;
  const waiting = step?.blocks.some((b) => b.type === "quiz" && !checked[b.id]?.right) ?? false;

  const go = (to: number) => {
    setDir(to > at ? 1 : -1);
    setAt(Math.max(-1, Math.min(steps.length, to)));
  };
  useEffect(() => {
    top.current?.closest("dialog")?.scrollTo?.({ top: 0 });
  }, [at]);

  // Save the place as the learner goes (a moment after each change), until the training is finished.
  const isPreview = Boolean(preview);
  useEffect(() => {
    if (at < 0 || at >= steps.length || result?.passed) return;
    const state: Saved = { at, answers, checked, firstTry, ticked: [...ticked] };
    const timer = setTimeout(() => {
      if (isPreview) {
        try {
          localStorage.setItem(tryKey(m.slug), JSON.stringify(state));
        } catch {
          // Storage full or blocked: the try just won't be remembered.
        }
      } else void api(`/training/${m.slug}/progress`, { method: "PUT", body: { state } }).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [at, answers, checked, firstTry, ticked, result, isPreview, m.slug, steps.length]);

  const startOver = () => {
    setAnswers({});
    setChecked({});
    setFirstTry({});
    setTicked(new Set());
    setSaved(null);
    if (isPreview) localStorage.removeItem(tryKey(m.slug));
    else void api(`/training/${m.slug}/progress`, { method: "DELETE" }).catch(() => {});
    go(0);
  };

  const check = (q: Quiz) =>
    act.run(async () => {
      const answer = answers[q.id] ?? [];
      const g = preview
        ? grade(preview.blocks.filter((b) => b.id === q.id), { [q.id]: answer }, 100).results[0]
        : await api<Graded>(`/training/${m.slug}/check`, { method: "POST", body: { id: q.id, answer } });
      setChecked((c) => ({ ...c, [q.id]: g }));
      setFirstTry((f) => (q.id in f ? f : { ...f, [q.id]: g.right }));
    });
  const retry = (id: string) => {
    setChecked((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== id)));
    setAnswers((a) => Object.fromEntries(Object.entries(a).filter(([k]) => k !== id)));
  };
  const finish = () =>
    act.run(async () => {
      if (questions.length) {
        const r = preview ? { ...grade(preview.blocks, answers, m.pass_score), pass_score: m.pass_score } : await api<Result>(`/training/${m.slug}/submit`, { method: "POST", body: { answers } });
        setResult(r);
        if (r.passed && preview) localStorage.removeItem(tryKey(m.slug));
        if (r.passed && !preview) reload();
      } else {
        if (!preview) await api(`/training/${m.slug}/complete`, { method: "POST" });
        setResult({ results: [], score: 100, passed: true, pass_score: 0 });
        if (preview) localStorage.removeItem(tryKey(m.slug));
        else reload();
      }
    });

  const firstRight = Object.values(firstTry).filter(Boolean).length;
  const open = tasks.filter((t) => !ticked.has(t.id));

  return (
    <div ref={top} className="flex min-h-[min(46rem,90dvh)] flex-col">
      <div className="sticky top-0 z-[5] bg-white/95 px-5 pt-5 pb-3 backdrop-blur sm:px-10">
        <div className="mr-14 flex items-center gap-3">
          <div className="flex flex-1 gap-1" role="progressbar" aria-label="Progress through the training" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={Math.max(0, Math.min(at + 1, steps.length))}>
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to step ${i + 1}`}
                onClick={() => go(i)}
                className={`h-2.5 flex-1 rounded-full transition-colors duration-300 ${i < at || at >= steps.length ? "bg-drexel-gold" : i === at ? "bg-drexel-blue" : "bg-slate-200 hover:bg-slate-300"}`}
              />
            ))}
          </div>
          <span className="shrink-0 text-sm font-semibold text-slate-600 tabular-nums">{at < 0 ? "Start" : at >= steps.length ? "Finish" : `${at + 1} / ${steps.length}`}</span>
        </div>
        {preview && <p className="mt-2 text-sm font-semibold text-amber-800">Preview · your place is kept in this browser, and no score is recorded</p>}
      </div>

      <div className="flex-1 px-5 pb-8 sm:px-10">
        <div key={at} className={`mx-auto max-w-3xl ${dir > 0 ? "portal-step" : "portal-step-back"}`}>
          {at < 0 && <Intro lesson={lesson} steps={steps.length} questions={questions.length} saved={saved} onStartOver={startOver} />}
          {step && (
            <div className="space-y-7 pt-6">
              {step.blocks.map((b) => (
                <BlockView
                  key={b.id}
                  block={b}
                  number={b.type === "quiz" ? questions.findIndex((q) => q.id === b.id) + 1 : 0}
                  files={files}
                  chosen={answers[b.id] ?? []}
                  onChoose={(c) => !checked[b.id] && setAnswers((a) => ({ ...a, [b.id]: c }))}
                  graded={checked[b.id]}
                  onCheck={() => b.type === "quiz" && check(b)}
                  onRetry={() => retry(b.id)}
                  busy={act.busy}
                  ticked={ticked.has(b.id)}
                  onTick={(v) => setTicked((t) => { const n = new Set(t); if (v) n.add(b.id); else n.delete(b.id); return n; })}
                />
              ))}
            </div>
          )}
          {at >= steps.length && (
            <Finish
              lesson={lesson}
              questions={questions.length}
              firstRight={firstRight}
              unanswered={questions.filter((q) => !checked[q.id]?.right).length}
              openTasks={open.map((t) => ({ id: t.id, text: (t as { text: string }).text }))}
              onTick={(id) => setTicked((t) => new Set(t).add(id))}
              result={result}
              preview={Boolean(preview)}
              busy={act.busy}
              onFinish={finish}
              onReview={() => go(Math.max(0, steps.findIndex((s) => s.blocks.some((b) => b.type === "quiz" && !checked[b.id]?.right))))}
              onClose={onClose}
            />
          )}
          {act.error && <div className="mt-5"><Notice>{act.error}</Notice></div>}
        </div>
      </div>

      {at < steps.length && (
        <div className="sticky bottom-0 z-[5] border-t border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-10">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            {at >= 0 && <button type="button" onClick={() => go(at - 1)} className="min-h-12 rounded-full px-5 font-semibold text-drexel-navy hover:bg-slate-100">Back</button>}
            <span className="flex-1 text-sm text-slate-600">{waiting ? "Answer the question to go on." : ""}</span>
            <button
              type="button"
              disabled={waiting || (at < 0 && !steps.length)}
              onClick={() => go(at < 0 && saved ? saved.at : at + 1)}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-drexel-gold px-7 text-lg font-semibold text-drexel-navy shadow-sm hover:bg-[#ffe066] disabled:opacity-40"
            >
              {at < 0 ? (saved ? `Resume at step ${saved.at + 1}` : lesson.completed_at ? "Go through again" : "Start") : at === steps.length - 1 ? "Finish" : "Continue"}
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Intro({ lesson, steps, questions, saved, onStartOver }: { lesson: Lesson; steps: number; questions: number; saved: Saved | null; onStartOver: () => void }) {
  const m = lesson.module;
  return (
    <div className="pt-4">
      <div className="overflow-hidden rounded-[2rem]">
        <Cover m={m} big className="aspect-[2/1] w-full sm:aspect-[5/2]" />
      </div>
      <p className="mt-7 text-sm font-semibold tracking-wide text-drexel-blue uppercase">Training{m.required ? " · required" : ""}</p>
      <h2 className="mt-1 pr-4 text-[clamp(2rem,1.5rem+2vw,3rem)] leading-[1.05] font-medium tracking-[-0.03em] text-drexel-navy">{m.title}</h2>
      {m.description && <p className="mt-3 max-w-prose text-xl text-slate-700">{m.description}</p>}
      <ul className="mt-6 flex flex-wrap gap-2 text-[0.95rem] font-semibold">
        {m.minutes ? <li className="rounded-full bg-[#eef3f9] px-4 py-2 text-drexel-navy">About {m.minutes} min</li> : null}
        {steps ? <li className="rounded-full bg-[#eef3f9] px-4 py-2 text-drexel-navy">{steps} steps</li> : null}
        {questions ? <li className="rounded-full bg-drexel-gold/30 px-4 py-2 text-drexel-navy">{questions} quiz {questions === 1 ? "question" : "questions"}</li> : null}
        {(m.my_due ?? m.due_on) ? <li className="rounded-full bg-[#eef3f9] px-4 py-2 text-drexel-navy">Due {day(m.my_due ?? m.due_on)}</li> : null}
      </ul>
      {saved && (
        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-3xl bg-drexel-gold/20 p-5">
          <div className="relative grid size-14 place-items-center text-drexel-navy">
            <Ring value={steps ? saved.at / steps : 0} size={56} width={6} />
            <span className="absolute text-sm font-bold">{Math.round((100 * saved.at) / Math.max(1, steps))}%</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold text-drexel-navy">Welcome back. You were on step {saved.at + 1} of {steps}.</p>
            <p className="text-slate-700">Your answers so far are kept. Resume below, or start again from the top.</p>
          </div>
          <button type="button" onClick={onStartOver} className="min-h-11 rounded-full px-4 font-semibold text-drexel-navy underline underline-offset-4 hover:bg-white/60">Start over</button>
        </div>
      )}
      {lesson.completed_at && <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 font-semibold text-emerald-900"><Icon name="check" />You finished this {when(lesson.completed_at)}.</p>}
      {!steps && !m.url && <p className="mt-6 rounded-3xl bg-amber-50 p-6 text-lg text-amber-950">No lesson has been added to this training yet. An admin can add one under Build training → Edit.</p>}
      {!steps && m.url && (
        <a href={m.url} target="_blank" rel="noopener noreferrer" className="mt-6 flex items-center justify-between gap-4 rounded-3xl bg-[#eef3f9] p-6 text-lg font-semibold text-drexel-navy hover:bg-[#e2ebf5]">
          Open the training<Icon name="out" />
        </a>
      )}
    </div>
  );
}

function Finish(p: {
  lesson: Lesson;
  questions: number;
  firstRight: number;
  unanswered: number;
  openTasks: { id: string; text: string }[];
  onTick: (id: string) => void;
  result: Result | null;
  preview: boolean;
  busy: boolean;
  onFinish: () => void;
  onReview: () => void;
  onClose: () => void;
}) {
  if (p.result?.passed) {
    return (
      <div className="relative pt-10 text-center">
        <Confetti />
        <div className="portal-bounce mx-auto grid size-36 place-items-center rounded-full bg-drexel-gold text-drexel-navy shadow-lg">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-20"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <h2 className="mt-7 text-4xl font-semibold text-drexel-navy">{p.questions ? `You passed with ${p.result.score}%` : "Training done"}</h2>
        <p className="mx-auto mt-3 max-w-md text-xl text-slate-700">{p.preview ? "In the real training, this marks it done." : `“${p.lesson.module.title}” is done. Your joining checklist updates on its own.`}</p>
        {p.questions > 0 && <p className="mt-2 text-slate-600">{p.firstRight} of {p.questions} right on the first try.</p>}
        <button type="button" onClick={p.onClose} className="mt-8 min-h-12 rounded-full bg-drexel-navy px-8 text-lg font-semibold text-white hover:bg-[#0a2c55]">Close</button>
      </div>
    );
  }
  const ready = p.unanswered === 0 && p.openTasks.length === 0;
  return (
    <div className="pt-10 text-center">
      <div className="relative mx-auto grid size-36 place-items-center text-drexel-blue">
        <Ring value={p.questions ? (p.questions - p.unanswered) / p.questions : 1} size={144} width={12} />
        <span className="absolute text-3xl font-semibold text-drexel-navy">{p.questions ? `${p.questions - p.unanswered}/${p.questions}` : "✓"}</span>
      </div>
      <h2 className="mt-6 text-3xl font-semibold text-drexel-navy">{ready ? "Ready to finish" : "Almost there"}</h2>
      {p.result && !p.result.passed && <p className="mt-2 text-lg text-red-800">{p.result.score}% this time. {p.result.pass_score}% passes.</p>}
      {p.unanswered > 0 && (
        <p className="mx-auto mt-3 max-w-md text-lg text-slate-700">
          {p.unanswered === 1 ? "One question still needs" : `${p.unanswered} questions still need`} a right answer.{" "}
          <button type="button" onClick={p.onReview} className="font-semibold text-drexel-blue underline underline-offset-4">Go back to it</button>
        </p>
      )}
      {p.openTasks.length > 0 && (
        <div className="mx-auto mt-6 max-w-lg space-y-2 text-left">
          <p className="text-center font-semibold text-drexel-navy">Tick these off when they’re done:</p>
          {p.openTasks.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-dashed border-slate-300 p-4">
              <input type="checkbox" onChange={() => p.onTick(t.id)} className="mt-1 size-5 accent-emerald-700" />
              <span className="text-lg">{t.text}</span>
            </label>
          ))}
        </div>
      )}
      <button type="button" disabled={!ready || p.busy} onClick={p.onFinish} className="mt-8 min-h-14 rounded-full bg-drexel-gold px-10 text-xl font-semibold text-drexel-navy shadow-sm hover:bg-[#ffe066] disabled:opacity-40">
        {p.busy ? "Saving…" : p.questions ? "Finish and record my score" : "Mark as done"}
      </button>
    </div>
  );
}

/** Falling confetti in GSA colors. Positions come from the index, so every render draws the same picture. */
function Confetti() {
  const colors = ["#ffc517", "#07294d", "#6cc4ff", "#ff917a", "#5fdaa6", "#bda8ff"];
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      {Array.from({ length: 48 }, (_, i) => {
        const style = {
          left: `${(i * 37) % 100}%`,
          background: colors[i % colors.length],
          "--drift": `${((i * 53) % 120) - 60}px`,
          "--spin": `${((i * 97) % 720) - 360}deg`,
          "--fall": `${2.2 + ((i * 13) % 17) / 10}s`,
          "--wait": `${((i * 7) % 10) / 20}s`,
        } as CSSProperties;
        return <span key={i} className={`portal-confetti absolute top-0 block opacity-0 ${i % 3 ? "h-3 w-2" : "size-2.5 rounded-full"}`} style={style} />;
      })}
    </div>
  );
}

const size = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);
const fileKind = (t: string) => (t.includes("pdf") ? "PDF" : t.includes("presentation") ? "PowerPoint" : t.includes("word") ? "Word" : t.includes("sheet") ? "Excel" : "File");
const fileUrl = (id: number) => `/api/portal/advanced/training/files/${id}`;
const label = "text-sm font-semibold tracking-wide uppercase";

function BlockView({ block: b, number, files, chosen, onChoose, graded, onCheck, onRetry, busy, ticked, onTick }: {
  block: Learner;
  number: number;
  files: FileInfo[];
  chosen: number[];
  onChoose: (c: number[]) => void;
  graded?: Graded;
  onCheck: () => void;
  onRetry: () => void;
  busy: boolean;
  ticked: boolean;
  onTick: (v: boolean) => void;
}) {
  switch (b.type) {
    case "heading":
      return <h3 className="text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)] leading-tight font-semibold tracking-[-0.02em] text-drexel-navy">{b.text}</h3>;
    case "text":
      return <Rich text={b.text} />;
    case "letter":
      return (
        <figure className="relative rounded-[2rem] bg-drexel-gold/15 p-7 pt-10 sm:p-9 sm:pt-11">
          <span aria-hidden="true" className="absolute top-1 left-6 font-serif text-7xl leading-none text-drexel-gold">“</span>
          <blockquote className="relative text-xl leading-relaxed text-slate-900"><Rich text={b.text} /></blockquote>
          <figcaption className="mt-5 flex items-center gap-3 font-semibold text-drexel-navy">
            <span className="grid size-10 place-items-center rounded-full bg-drexel-navy text-white"><Icon name="team" className="size-5" /></span>
            {b.from}
          </figcaption>
        </figure>
      );
    case "callout":
      return <Callout tone={b.tone} title={b.title} text={b.text} />;
    case "video":
      return <Video url={b.url} caption={b.caption} transcript={b.transcript} />;
    case "image":
      return b.file ? (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element -- lesson file served by the portal */}
          <img src={fileUrl(b.file)} alt={b.alt} className="w-full rounded-[2rem] shadow-sm" />
          {b.caption && <figcaption className="mt-3 text-center text-slate-600">{b.caption}</figcaption>}
        </figure>
      ) : null;
    case "file": {
      const f = files.find((x) => x.id === b.file);
      return b.file ? (
        <a href={fileUrl(b.file)} className="flex items-center gap-4 rounded-3xl bg-[#eef3f9] p-5 hover:bg-[#e2ebf5]">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-drexel-navy text-sm font-bold text-white">{f ? fileKind(f.type).slice(0, 3).toUpperCase() : "FILE"}</span>
          <span className="min-w-0 flex-1"><span className="block text-lg font-semibold text-drexel-navy">{b.label}</span>{f && <span className="text-sm text-slate-600">{fileKind(f.type)}, {size(f.size)}</span>}</span>
          <span className="font-semibold text-drexel-blue">Download</span>
        </a>
      ) : null;
    }
    case "task":
      return (
        <section className="rounded-[2rem] bg-[#eef3f9] p-7 sm:p-9">
          <p className={`${label} text-drexel-blue`}>Go do this</p>
          <label className="mt-3 flex cursor-pointer items-start gap-4">
            <input type="checkbox" checked={ticked} onChange={(e) => onTick(e.target.checked)} className="mt-1.5 size-6 accent-emerald-700" />
            <span className="text-xl">{b.text}</span>
          </label>
          {b.url && (
            <a href={b.url} {...(b.url.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-drexel-navy px-5 font-semibold text-white hover:bg-[#0a2c55]">
              Open it <Icon name="out" className="size-4" />
            </a>
          )}
          <p className="mt-4 text-slate-600">You can tick it later, before you finish.</p>
        </section>
      );
    case "cards":
      return <Cards cards={b.cards} />;
    case "scenario":
      return <Scenario prompt={b.prompt} choices={b.choices} />;
    case "steps":
      return <Process title={b.title} steps={b.steps} />;
    case "sort":
      return <Sort prompt={b.prompt} groups={b.groups} items={b.items} />;
    case "hotspots":
      return <Hotspots file={b.file} alt={b.alt} spots={b.spots} />;
    case "quiz": {
      const multiple = "multiple" in b ? b.multiple : (b as { correct: number[] }).correct.length > 1;
      return (
        <fieldset className={`rounded-[2rem] p-7 transition-colors sm:p-9 ${graded ? (graded.right ? "bg-emerald-50" : "portal-shake bg-red-50") : "bg-[#f4f7fb]"}`}>
          <legend className="sr-only">Question {number}</legend>
          <p className={`${label} text-drexel-blue`}>Question {number}{multiple ? " · choose all that apply" : ""}</p>
          <p className="mt-2 text-2xl leading-snug font-semibold text-drexel-navy">{b.question}</p>
          <div className="mt-5 grid gap-2.5">
            {b.choices.map((c, j) => {
              const on = chosen.includes(j);
              const right = graded?.right && graded.correct.includes(j);
              return (
                <label key={j} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-2 bg-white px-5 py-3 text-lg transition ${right ? "border-emerald-600" : on ? (graded && !graded.right ? "border-red-500" : "border-drexel-blue") : "border-transparent shadow-sm hover:border-slate-300"}`}>
                  <input type={multiple ? "checkbox" : "radio"} name={b.id} checked={on} disabled={Boolean(graded)} onChange={() => onChoose(multiple ? (on ? chosen.filter((x) => x !== j) : [...chosen, j]) : [j])} className="size-5 accent-drexel-blue" />
                  <span className="flex-1">{c}</span>
                </label>
              );
            })}
          </div>
          {!graded && (
            <button type="button" disabled={!chosen.length || busy} onClick={onCheck} className="mt-5 min-h-12 rounded-full bg-drexel-navy px-7 text-lg font-semibold text-white hover:bg-[#0a2c55] disabled:opacity-40">Check</button>
          )}
          {graded && (
            <div aria-live="polite" className={`mt-5 flex items-start gap-4 rounded-2xl p-5 ${graded.right ? "bg-emerald-600 text-white" : "bg-white"}`}>
              <span className={`portal-bounce grid size-11 shrink-0 place-items-center rounded-full text-xl font-bold ${graded.right ? "bg-white text-emerald-700" : "bg-red-100 text-red-700"}`}>{graded.right ? "✓" : "✕"}</span>
              <div className="flex-1">
                <p className="text-xl font-semibold">{graded.right ? "That’s right!" : "Not quite."}</p>
                {graded.right && graded.why && <p className="mt-1 text-lg">{graded.why}</p>}
                {!graded.right && (
                  <>
                    <p className="mt-1 text-lg text-slate-700">Have another look and try again.</p>
                    <button type="button" onClick={onRetry} className="mt-3 min-h-11 rounded-full bg-drexel-gold px-5 font-semibold text-drexel-navy">Try again</button>
                  </>
                )}
              </div>
            </div>
          )}
        </fieldset>
      );
    }
  }
}

const TONE_LOOK: Record<Tone, { box: string; dot: string; glyph: string }> = {
  tip: { box: "bg-[#e7f6ee] text-emerald-950", dot: "bg-emerald-600", glyph: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" },
  warning: { box: "bg-[#fff1e6] text-orange-950", dot: "bg-orange-600", glyph: "M12 4l9 16H3z M12 10v4 M12 17h.01" },
  fact: { box: "bg-[#e9e3ff] text-[#2e1a6e]", dot: "bg-[#5636b3]", glyph: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 11v5 M12 7.5h.01" },
};

function Callout({ tone, title, text }: { tone: Tone; title?: string; text: string }) {
  const look = TONE_LOOK[tone];
  return (
    <aside className={`flex gap-4 rounded-[2rem] p-6 sm:p-7 ${look.box}`}>
      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl text-white ${look.dot}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6"><path d={look.glyph} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
      <div className="min-w-0">
        <p className={label}>{TONES.find((t) => t.tone === tone)?.label}</p>
        {title && <p className="mt-1 text-xl font-semibold">{title}</p>}
        <div className="mt-1"><Rich text={text} /></div>
      </div>
    </aside>
  );
}

function Video({ url, caption, transcript }: { url: string; caption?: string; transcript?: string }) {
  const v = videoEmbed(url);
  return (
    <figure>
      {v.embed ? (
        <div className="aspect-video overflow-hidden rounded-[2rem] bg-black shadow-sm">
          <iframe src={v.embed} title={caption || "Training video"} className="size-full" allow="fullscreen; picture-in-picture; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" loading="lazy" />
        </div>
      ) : (
        <a href={url} target="_blank" rel="noopener noreferrer" className="group relative flex aspect-video flex-col items-center justify-center gap-3 overflow-hidden rounded-[2rem] bg-gradient-to-br from-drexel-navy to-[#2f6fb2] p-6 text-center text-white">
          <span className="grid size-20 place-items-center rounded-full bg-drexel-gold text-drexel-navy shadow-lg transition-transform group-hover:scale-110"><svg aria-hidden="true" viewBox="0 0 24 24" className="ml-1 size-9"><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></svg></span>
          <span className="text-xl font-semibold">Watch{v.host ? ` on ${v.host}` : " the video"}</span>
          {v.host === "SharePoint" || v.host === "Microsoft Stream" ? <span className="text-white/80">Opens with your Drexel sign-in.</span> : null}
        </a>
      )}
      {caption && <figcaption className="mt-3 text-center text-slate-600">{caption}</figcaption>}
      {transcript && (
        <details className="mt-3 rounded-2xl bg-slate-50 p-4">
          <summary className="cursor-pointer font-semibold text-drexel-navy">Read the transcript</summary>
          <div className="mt-3 text-slate-800"><Rich text={transcript} /></div>
        </details>
      )}
    </figure>
  );
}

/** Flashcards one at a time, flipped with a click. */
function Cards({ cards }: { cards: { front: string; back: string }[] }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const c = cards[i];
  const flip = () => (setFlipped((f) => !f), setSeen((s) => new Set(s).add(i)));
  const move = (to: number) => (setI((to + cards.length) % cards.length), setFlipped(false));
  return (
    <section>
      <p className={`${label} text-drexel-blue`}>Flashcards · {seen.size} of {cards.length} flipped</p>
      <div className="mt-4 [perspective:1200px]">
        <button
          type="button"
          onClick={flip}
          aria-label={flipped ? `Back of card ${i + 1}: ${c.back}. Click to see the front.` : `Card ${i + 1}: ${c.front}. Click to flip.`}
          className="relative block h-64 w-full transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none"
          style={{ transform: flipped ? "rotateY(180deg)" : "none" }}
        >
          <span className="absolute inset-0 flex flex-col items-center justify-center rounded-[2rem] bg-drexel-navy p-8 text-center text-white shadow-md [backface-visibility:hidden]">
            <span className="text-3xl font-semibold">{c.front}</span>
            <span className="mt-4 text-sm text-white/70">Click to flip</span>
          </span>
          <span className="absolute inset-0 flex items-center justify-center rounded-[2rem] bg-drexel-gold p-8 text-center text-xl text-drexel-navy shadow-md [backface-visibility:hidden] [transform:rotateY(180deg)]">{c.back}</span>
        </button>
      </div>
      {cards.length > 1 && (
        <div className="mt-4 flex items-center justify-center gap-4">
          <button type="button" aria-label="Previous card" onClick={() => move(i - 1)} className="grid size-12 place-items-center rounded-full bg-[#eef3f9] text-xl text-drexel-navy hover:bg-[#e2ebf5]">←</button>
          <span className="flex gap-1.5">{cards.map((_, k) => <span key={k} className={`size-2.5 rounded-full ${k === i ? "bg-drexel-navy" : seen.has(k) ? "bg-drexel-gold" : "bg-slate-300"}`} />)}</span>
          <button type="button" aria-label="Next card" onClick={() => move(i + 1)} className="grid size-12 place-items-center rounded-full bg-[#eef3f9] text-xl text-drexel-navy hover:bg-[#e2ebf5]">→</button>
        </div>
      )}
    </section>
  );
}

function Scenario({ prompt, choices }: { prompt: string; choices: { text: string; outcome: string; good: boolean }[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const p = picked === null ? null : choices[picked];
  return (
    <section className="overflow-hidden rounded-[2rem] bg-drexel-navy text-white">
      <div className="p-7 sm:p-9">
        <p className={`${label} text-drexel-gold`}>What would you do?</p>
        <p className="mt-3 text-2xl leading-snug font-semibold">{prompt}</p>
        <div className="mt-6 grid gap-3">
          {choices.map((c, j) => (
            <button key={j} type="button" aria-pressed={picked === j} onClick={() => setPicked(j)} className={`flex min-h-14 items-center gap-4 rounded-2xl px-5 py-3 text-left text-lg transition ${picked === j ? "bg-white text-drexel-navy" : "bg-white/10 hover:bg-white/20"}`}>
              <span className={`grid size-9 shrink-0 place-items-center rounded-full font-bold ${picked === j ? "bg-drexel-gold text-drexel-navy" : "bg-white/15"}`}>{String.fromCharCode(65 + j)}</span>
              {c.text}
            </button>
          ))}
        </div>
      </div>
      {p && (
        <div key={picked} aria-live="polite" className={`portal-step p-7 text-lg sm:px-9 ${p.good ? "bg-emerald-600" : "bg-[#c2410c]"}`}>
          <p className="text-xl font-semibold">{p.good ? "Good call." : "Think again."}</p>
          <p className="mt-1">{p.outcome}</p>
          {!p.good && <p className="mt-2 text-white/85">Try another choice.</p>}
        </div>
      )}
    </section>
  );
}

/** A process, one numbered step at a time. */
function Process({ title, steps }: { title?: string; steps: { title: string; text: string }[] }) {
  const [i, setI] = useState(0);
  const s = steps[i];
  return (
    <section className="rounded-[2rem] bg-[#f4f7fb] p-7 sm:p-9">
      <p className={`${label} text-drexel-blue`}>Step by step</p>
      {title && <p className="mt-2 text-2xl font-semibold text-drexel-navy">{title}</p>}
      <ol className="mt-6 flex items-center">
        {steps.map((x, k) => (
          <li key={k} className="flex flex-1 items-center last:flex-none">
            <button
              type="button"
              aria-label={`Step ${k + 1}: ${x.title}`}
              aria-current={k === i ? "step" : undefined}
              onClick={() => setI(k)}
              className={`grid size-11 shrink-0 place-items-center rounded-full text-lg font-bold transition ${k === i ? "scale-110 bg-drexel-gold text-drexel-navy shadow" : k < i ? "bg-drexel-navy text-white" : "bg-white text-slate-500 ring-1 ring-slate-300"}`}
            >
              {k < i ? "✓" : k + 1}
            </button>
            {k < steps.length - 1 && <span className={`h-1 flex-1 rounded-full ${k < i ? "bg-drexel-navy" : "bg-slate-300"}`} />}
          </li>
        ))}
      </ol>
      <div key={i} className="portal-step mt-6 rounded-3xl bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold text-slate-500">Step {i + 1} of {steps.length}</p>
        <p className="mt-1 text-2xl font-semibold text-drexel-navy">{s.title}</p>
        <div className="mt-2 text-slate-800"><Rich text={s.text} /></div>
      </div>
      <div className="mt-4 flex justify-between">
        <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="min-h-11 rounded-full px-5 font-semibold text-drexel-navy hover:bg-white disabled:opacity-30">← Previous</button>
        <button type="button" disabled={i === steps.length - 1} onClick={() => setI(i + 1)} className="min-h-11 rounded-full bg-drexel-navy px-5 font-semibold text-white hover:bg-[#0a2c55] disabled:opacity-30">Next step →</button>
      </div>
    </section>
  );
}

/** Tap an item, then tap the group it belongs in. Wrong picks shake and stay put. */
function Sort({ prompt, groups, items }: { prompt: string; groups: string[]; items: { text: string; group: number }[] }) {
  const [placed, setPlaced] = useState<Record<number, number>>({});
  const [held, setHeld] = useState<number | null>(null);
  const [miss, setMiss] = useState<{ item: number; n: number } | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const left = items.map((_, k) => k).filter((k) => !(k in placed));
  const drop = (g: number) => {
    if (held === null) return;
    if (items[held].group === g) {
      setPlaced((p) => ({ ...p, [held]: g }));
      setHeld(left.find((k) => k !== held) ?? null);
      setMiss(null);
    } else {
      setMistakes((n) => n + 1);
      setMiss((m) => ({ item: held, n: (m?.n ?? 0) + 1 }));
    }
  };
  const colors = ["bg-[#d9effd] ring-[#6cc4ff]", "bg-[#ffe3dc] ring-[#ff917a]", "bg-[#d5f5e6] ring-[#5fdaa6]", "bg-[#e9e3ff] ring-[#bda8ff]"];
  return (
    <section className="rounded-[2rem] bg-[#f4f7fb] p-7 sm:p-9">
      <p className={`${label} text-drexel-blue`}>Sorting game</p>
      <p className="mt-2 text-2xl font-semibold text-drexel-navy">{prompt}</p>
      {left.length > 0 ? (
        <>
          <p className="mt-4 text-slate-700">{held === null ? "Tap an item, then tap the group it belongs in." : miss?.item === held ? "Not that group. Try another one." : "Now tap its group."}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {left.map((k) => (
              <li key={`${k}-${miss?.item === k ? miss.n : 0}`}>
                <button
                  type="button"
                  aria-pressed={held === k}
                  onClick={() => setHeld(k)}
                  className={`min-h-12 rounded-2xl px-4 text-lg font-semibold shadow-sm transition ${miss?.item === k ? "portal-shake" : ""} ${held === k ? "-translate-y-1 bg-drexel-navy text-white shadow-md" : "bg-white text-drexel-navy hover:-translate-y-0.5"}`}
                >
                  {items[k].text}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="portal-bounce mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2 text-lg font-semibold text-white">
          <Icon name="check" />All sorted{mistakes ? `, with ${mistakes} ${mistakes === 1 ? "slip" : "slips"} along the way` : " without a slip"}!
        </p>
      )}
      <div className={`mt-6 grid gap-3 ${groups.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {groups.map((g, gi) => (
          <button key={gi} type="button" onClick={() => drop(gi)} disabled={held === null} className={`min-h-36 rounded-3xl p-4 text-left ring-2 transition ${colors[gi % colors.length]} ${held !== null ? "ring-offset-2 hover:scale-[1.01]" : "ring-transparent"}`}>
            <span className="block text-lg font-semibold text-drexel-navy">{g}</span>
            <span className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(placed).filter(([, pg]) => pg === gi).map(([k]) => (
                <span key={k} className="portal-bounce rounded-xl bg-white px-3 py-1.5 font-semibold text-drexel-navy shadow-sm">✓ {items[Number(k)].text}</span>
              ))}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** A picture with numbered spots. Each opens an explanation. */
function Hotspots({ file, alt, spots }: { file: number; alt: string; spots: { x: number; y: number; title: string; text: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const show = (k: number) => (setOpen(k), setSeen((s) => new Set(s).add(k)));
  const s = open === null ? null : spots[open];
  return (
    <section>
      <p className={`${label} text-drexel-blue`}>Explore the picture · {seen.size} of {spots.length} spots opened</p>
      <div className="relative mt-4 overflow-hidden rounded-[2rem] shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element -- lesson file served by the portal */}
        {file ? <img src={fileUrl(file)} alt={alt} className="block w-full" /> : <div className="aspect-video bg-slate-200" />}
        {spots.map((p, k) => (
          <button
            key={k}
            type="button"
            aria-label={`Spot ${k + 1}: ${p.title}`}
            aria-pressed={open === k}
            onClick={() => show(k)}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            className={`absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-white text-lg font-bold shadow-lg transition ${open === k ? "scale-110 bg-drexel-navy text-white" : seen.has(k) ? "bg-white text-drexel-navy" : "portal-pulse bg-drexel-gold text-drexel-navy"}`}
          >
            {k + 1}
          </button>
        ))}
      </div>
      {s ? (
        <div key={open} className="portal-step mt-4 flex gap-4 rounded-3xl bg-drexel-navy p-6 text-white">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-drexel-gold text-lg font-bold text-drexel-navy">{(open ?? 0) + 1}</span>
          <div>
            <p className="text-xl font-semibold">{s.title}</p>
            <p className="mt-1 text-lg text-white/90">{s.text}</p>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-center text-slate-600">Tap a numbered spot to learn about it.</p>
      )}
    </section>
  );
}

/** Paragraphs, "- " lists, **bold**, [links](https://…) and bare https links. No HTML is ever inserted. */
export function Rich({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-lg leading-relaxed">
      {text.split(/\n\s*\n/).map((para, i) => {
        const lines = para.split("\n").filter((l) => l.trim());
        if (lines.length && lines.every((l) => /^\s*[-*]\s+/.test(l))) {
          return <ul key={i} className="list-disc space-y-1 pl-6">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*]\s+/, ""))}</li>)}</ul>;
        }
        return <p key={i}>{lines.flatMap((l, j) => (j ? [<br key={`br${j}`} />, ...inline(l)] : inline(l)))}</p>;
      })}
    </div>
  );
}

function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\((?:https:\/\/|\/portal\/)[^)\s]+\)|https:\/\/[^\s)]+)/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const md = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    const href = md ? md[2] : /^https:\/\//.test(part) ? part : null;
    if (href) {
      return (
        <a key={i} href={href} {...(href.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="font-semibold text-drexel-blue underline underline-offset-4">
          {md ? md[1] : part}
        </a>
      );
    }
    return part;
  });
}
