"use client";

import { useRef, useState, type ReactNode } from "react";
import { api, ApiError, DEPARTMENTS, type Module } from "./api";
import { Icon } from "./icons";
import { Player } from "./training-player";
import { Cover } from "./training-art";
import { BLOCKS, blank, CATEGORIES, LIMITS, readBlocks, TONES, videoEmbed, type Block, type BlockType, type Tone } from "./training-rules";
import { Button, Field, inputCls, Notice, Sheet, useAction, useLoad } from "./ui";

type FileInfo = { id: number; name: string; type: string; size: number };
type Edit = { module: Module & { pass_score: number; published: boolean; cover?: number | null }; draft: Block[]; files: FileInfo[] };

const newId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function uploadFile(slug: string, file: File): Promise<FileInfo> {
  if (file.size > LIMITS.file) throw new Error("That file is too large. Keep lesson files under 20 MB; put long videos on SharePoint and link them.");
  const res = await fetch(`/api/portal/advanced/training/${slug}/files`, { method: "POST", body: file, headers: { "content-type": file.type || "application/octet-stream", "x-file-name": encodeURIComponent(file.name) }, credentials: "same-origin" });
  const data = (await res.json().catch(() => null)) as { file: FileInfo; error?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `The file couldn't be saved (${res.status}).`);
  return data!.file;
}

/** Build or change a training: its settings, and the lesson as a list of blocks. Saved as a draft until published. */
export function Builder({ slug, filesOn, onClose, onChanged }: { slug: string; filesOn: boolean; onClose: () => void; onChanged: () => void }) {
  const edit = useLoad(() => api<Edit>(`/training/${slug}?edit=1`), slug);
  return (
    <Sheet label="Build training" onClose={onClose} guard={() => !document.querySelector("[data-dirty=true]") || confirm("Leave without saving your changes?")}>
      {edit.error && <div className="p-8"><Notice>{edit.error}</Notice></div>}
      {!edit.data && !edit.error && <p role="status" className="p-8 text-slate-600">Opening the builder…</p>}
      {edit.data && <Form data={edit.data} filesOn={filesOn} onSaved={() => (edit.reload(), onChanged())} onClose={onClose} />}
    </Sheet>
  );
}

function Form({ data, filesOn, onSaved, onClose }: { data: Edit; filesOn: boolean; onSaved: () => void; onClose: () => void }) {
  const m = data.module;
  const [blocks, setBlocks] = useState<Block[]>(data.draft);
  const [files, setFiles] = useState<FileInfo[]>(data.files);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState<Edit["module"] | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [cover, setCover] = useState<number | null>(m.cover ?? null);
  const coverAct = useAction();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const act = useAction();

  const change = (next: Block[]) => (setBlocks(next), setDirty(true), setSaved(null));
  const put = (i: number, b: Block) => change(blocks.map((x, j) => (j === i ? b : x)));
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    change(next);
  };
  const settings = () => {
    const f = new FormData(form.current!);
    const v = (k: string) => String(f.get(k) ?? "").trim() || null;
    return {
      title: v("title"),
      description: v("description"),
      url: v("url"),
      minutes: v("minutes") ? Number(v("minutes")) : null,
      pass_score: Number(v("pass_score") ?? 80),
      due_on: v("due_on"),
      due_days: v("due_days") ? Number(v("due_days")) : null,
      category: v("category"),
      required: f.get("required") === "on",
      departments: f.getAll("departments").join(",") || null,
      cover,
    };
  };
  const save = () => api(`/training/${m.slug}`, { method: "PATCH", body: { ...settings(), draft: blocks } });
  const check = () => {
    try {
      readBlocks(blocks);
      setProblem(null);
      return true;
    } catch (e) {
      setProblem((e as Error).message);
      return false;
    }
  };

  return (
    <div className="p-5 sm:p-8" data-dirty={dirty}>
      <p className="text-sm font-semibold tracking-wide text-drexel-blue uppercase">{m.published ? "Published training" : "Draft: only admins can see it"}</p>
      <h2 className="mt-1 pr-12 text-3xl font-semibold text-drexel-navy">{m.title}</h2>

      <form ref={form} onChange={() => (setDirty(true), setSaved(null))} onSubmit={(e) => e.preventDefault()} className="mt-6 grid gap-4 rounded-3xl bg-[#f2f5f9] p-5 sm:grid-cols-2 sm:p-6">
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <Cover m={{ ...m, cover }} className="aspect-[2/1] w-56 rounded-2xl" />
          <div className="space-y-2">
            <p className="font-semibold text-drexel-navy">Cover</p>
            <p className="max-w-xs text-sm text-slate-600">{cover ? "Your picture." : "Drawn from the title and department. Upload a picture to use your own."}</p>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-white px-5 font-semibold text-drexel-navy ring-1 ring-slate-300 hover:bg-slate-50 has-focus-visible:outline-3 has-focus-visible:outline-drexel-blue">
                {coverAct.busy ? "Uploading…" : "Upload a cover"}
                <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" disabled={!filesOn || coverAct.busy} className="sr-only" onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) coverAct.run(async () => { const f = await uploadFile(m.slug, file); setCover(f.id); setFiles((x) => [...x, f]); setDirty(true); });
                }} />
              </label>
              {cover && <button type="button" onClick={() => (setCover(null), setDirty(true))} className="min-h-11 px-2 font-semibold text-red-800 hover:underline">Use drawn art</button>}
            </div>
            {coverAct.error && <Notice>{coverAct.error}</Notice>}
          </div>
        </div>
        <Field label="Title"><input name="title" required maxLength={150} defaultValue={m.title} className={inputCls} /></Field>
        <Field label="About how many minutes"><input name="minutes" type="number" min={1} max={600} defaultValue={m.minutes ?? ""} className={inputCls} /></Field>
        <Field label="One-line description" className="sm:col-span-2"><input name="description" maxLength={500} defaultValue={m.description ?? ""} className={inputCls} /></Field>
        <Field label="Category">
          <select name="category" defaultValue={m.category ?? ""} className={inputCls}>
            <option value="">No category</option>
            {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Due within this many days of joining (optional)"><input name="due_days" type="number" min={1} max={365} placeholder="For example: 30" defaultValue={m.due_days ?? ""} className={inputCls} /></Field>
        <Field label="Or a due date for everyone (optional)"><input name="due_on" type="date" defaultValue={m.due_on ?? ""} className={inputCls} /></Field>
        <Field label="Score to pass the quiz (%)"><input name="pass_score" type="number" min={0} max={100} defaultValue={m.pass_score} className={inputCls} /></Field>
        <Field label="Outside link (optional, for training that lives elsewhere)" className="sm:col-span-2"><input name="url" type="url" placeholder="https://" defaultValue={m.url ?? ""} className={inputCls} /></Field>
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-semibold text-drexel-navy">Who it is for</legend>
          <p className="text-sm text-slate-600">Leave all unticked for the whole board.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DEPARTMENTS.map((d) => (
              <label key={d} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-white px-4 ring-1 ring-slate-200 has-checked:bg-[#e6eef7] has-checked:ring-drexel-blue">
                <input type="checkbox" name="departments" value={d} defaultChecked={(m.departments ?? "").split(",").includes(d)} className="accent-drexel-blue" />{d}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 font-semibold text-drexel-navy sm:col-span-2"><input type="checkbox" name="required" defaultChecked={Boolean(m.required)} className="size-5 accent-drexel-blue" />Required: counts toward the joining checklist</label>
      </form>

      <h3 className="mt-10 text-2xl font-semibold text-drexel-navy">The lesson</h3>
      <p className="text-slate-600">Stack blocks in any order. Quiz questions are marked when the learner checks their answers.</p>
      <ol className="mt-5 space-y-4">
        {blocks.map((b, i) => (
          <li key={b.id} className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
            <div className="mb-3 flex items-center gap-2">
              <span className="rounded-full bg-[#e6eef7] px-3 py-1 text-sm font-semibold text-drexel-navy">{i + 1}. {BLOCKS.find((x) => x.type === b.type)?.label}</span>
              <span className="flex-1" />
              <Small label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</Small>
              <Small label="Move down" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>↓</Small>
              <Small label="Remove block" onClick={() => change(blocks.filter((_, j) => j !== i))}>✕</Small>
            </div>
            <EditBlock block={b} slug={m.slug} filesOn={filesOn} files={files} onFile={(f) => setFiles((x) => [...x, f])} onChange={(nb) => put(i, nb)} />
          </li>
        ))}
      </ol>
      <div className="mt-5 rounded-3xl border-2 border-dashed border-slate-300 p-5">
        <p className="font-semibold text-drexel-navy">Add a block</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {BLOCKS.filter((x) => filesOn || !["image", "file", "hotspots"].includes(x.type)).map((x) => (
            <button key={x.type} type="button" onClick={() => change([...blocks, blank(x.type as BlockType, newId())])} className="rounded-2xl bg-[#f2f5f9] p-3 text-left hover:bg-[#e6eef7]">
              <span className="flex items-center gap-2 font-semibold text-drexel-navy"><Icon name="plus" className="size-4" />{x.label}</span>
              <span className="block text-sm text-slate-600">{x.hint}</span>
            </button>
          ))}
        </div>
        {!filesOn && <p className="mt-3 text-sm text-slate-600">Pictures and files appear here once file storage is switched on.</p>}
      </div>

      <div className="sticky bottom-0 -mx-5 mt-8 -mb-5 border-t border-slate-200 bg-white px-5 py-4 sm:-mx-8 sm:-mb-8 sm:px-8">
        {(act.error || problem) && <div className="mb-3"><Notice>{problem ?? act.error}</Notice></div>}
        {saved && <div className="mb-3"><Notice kind="ok">{saved}</Notice></div>}
        <div className="flex flex-wrap gap-2.5">
          <Button disabled={act.busy} onClick={() => act.run(save, () => (setDirty(false), setSaved("Draft saved. The board still sees the last published version."), onSaved()))}>Save draft</Button>
          <Button variant="quiet" onClick={() => setPreview({ ...m, ...settings(), title: settings().title ?? m.title, required: settings().required ? 1 : 0 })}>Preview</Button>
          <Button
            variant="quiet"
            disabled={act.busy}
            onClick={() => {
              if (!check()) return;
              const redo = m.published && confirm("Should everyone take it again?\n\nOK: earlier completions stop counting (the rules changed).\nCancel: keep them (small fixes).");
              if (!confirm(m.published ? "Publish these changes to the board?" : "Publish this training to the board?")) return;
              act.run(async () => {
                await save();
                await api(`/training/${m.slug}/publish`, { method: "POST", body: { redo } });
              }, () => (setDirty(false), setSaved(redo ? "Published. Everyone takes it again." : "Published to the board."), onSaved()));
            }}
          >
            Publish
          </Button>
          <span className="flex-1" />
          <Button
            variant="danger"
            disabled={act.busy}
            onClick={() => confirm(`Archive “${m.title}”? It disappears from the board's training list. Completions are kept.`) && act.run(() => api(`/training/${m.slug}`, { method: "PATCH", body: { active: false } }), () => (onSaved(), onClose()))}
          >
            Archive
          </Button>
        </div>
      </div>
      {preview && <Player slug={m.slug} preview={{ module: preview, blocks, files }} onClose={() => setPreview(null)} />}
    </div>
  );
}

function Small({ label, children, ...rest }: { label: string; children: ReactNode; disabled?: boolean; onClick: () => void }) {
  return <button type="button" aria-label={label} title={label} className="grid size-10 place-items-center rounded-full text-lg text-drexel-navy hover:bg-slate-100 disabled:opacity-30" {...rest}>{children}</button>;
}

const area = `${inputCls} min-h-28`;

function EditBlock({ block: b, slug, filesOn, files, onFile, onChange }: { block: Block; slug: string; filesOn: boolean; files: FileInfo[]; onFile: (f: FileInfo) => void; onChange: (b: Block) => void }) {
  const act = useAction();
  const pick = (accept: string, then: (f: FileInfo) => void) => (
    <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[#e6eef7] px-5 font-semibold text-drexel-navy hover:bg-[#d3e1f0] has-focus-visible:outline-3 has-focus-visible:outline-drexel-blue">
      {act.busy ? "Uploading…" : "Choose a file"}
      <input type="file" accept={accept} disabled={!filesOn || act.busy} className="sr-only" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) act.run(async () => { const f = await uploadFile(slug, file); onFile(f); then(f); });
      }} />
    </label>
  );
  switch (b.type) {
    case "heading":
      return <Field label="Heading"><input value={b.text} maxLength={150} onChange={(e) => onChange({ ...b, text: e.target.value })} className={inputCls} /></Field>;
    case "text":
      return <Field label="Text (blank line for a new paragraph, - for a list, **bold**)"><textarea value={b.text} maxLength={LIMITS.text} rows={6} onChange={(e) => onChange({ ...b, text: e.target.value })} className={area} /></Field>;
    case "letter":
      return (
        <div className="grid gap-3">
          <Field label="From (for example: VP of Finance, 2025–26)"><input value={b.from} maxLength={150} onChange={(e) => onChange({ ...b, from: e.target.value })} className={inputCls} /></Field>
          <Field label="The note"><textarea value={b.text} maxLength={LIMITS.text} rows={5} onChange={(e) => onChange({ ...b, text: e.target.value })} className={area} /></Field>
        </div>
      );
    case "video": {
      const v = b.url ? videoEmbed(b.url) : null;
      return (
        <div className="grid gap-3">
          <Field label="Video link"><input value={b.url} type="url" placeholder="https://" onChange={(e) => onChange({ ...b, url: e.target.value })} className={inputCls} /></Field>
          {v && (
            <p className={`text-sm ${v.embed ? "text-emerald-800" : "text-slate-700"}`}>
              {v.embed ? `Plays inside the lesson (${v.host}).` : v.host === "SharePoint" || v.host === "Microsoft Stream" ? "Opens on SharePoint with a Drexel sign-in. To play it inside the lesson, use the video's Share → Embed and paste the link from the embed code (it ends in embed.aspx?...)." : "Opens in a new tab."}
            </p>
          )}
          <Field label="Caption (optional)"><input value={b.caption ?? ""} maxLength={LIMITS.short} onChange={(e) => onChange({ ...b, caption: e.target.value })} className={inputCls} /></Field>
          <Field label="Transcript (optional, helps anyone who can't play sound)"><textarea value={b.transcript ?? ""} rows={3} onChange={(e) => onChange({ ...b, transcript: e.target.value })} className={area} /></Field>
        </div>
      );
    }
    case "image":
      return (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- lesson file served by the portal */}
            {b.file ? <img src={`/api/portal/advanced/training/files/${b.file}`} alt="" className="h-24 rounded-2xl object-cover" /> : null}
            {pick("image/jpeg,image/png,image/gif,image/webp", (f) => onChange({ ...b, file: f.id }))}
          </div>
          {act.error && <Notice>{act.error}</Notice>}
          <Field label="Describe the picture (for screen readers)"><input value={b.alt} maxLength={LIMITS.short} onChange={(e) => onChange({ ...b, alt: e.target.value })} className={inputCls} /></Field>
          <Field label="Caption (optional)"><input value={b.caption ?? ""} maxLength={LIMITS.short} onChange={(e) => onChange({ ...b, caption: e.target.value })} className={inputCls} /></Field>
        </div>
      );
    case "file": {
      const f = files.find((x) => x.id === b.file);
      return (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {f && <span className="font-semibold">{f.name}</span>}
            {pick(".pdf,.pptx,.docx,.xlsx", (nf) => onChange({ ...b, file: nf.id, label: b.label || nf.name.replace(/\.[^.]+$/, "") }))}
          </div>
          {act.error && <Notice>{act.error}</Notice>}
          <Field label="What it is (shown on the download button)"><input value={b.label} maxLength={150} onChange={(e) => onChange({ ...b, label: e.target.value })} className={inputCls} /></Field>
        </div>
      );
    }
    case "task":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="What to do"><input value={b.text} maxLength={500} onChange={(e) => onChange({ ...b, text: e.target.value })} className={inputCls} /></Field>
          <Field label="Link (optional)"><input value={b.url ?? ""} placeholder="https://" onChange={(e) => onChange({ ...b, url: e.target.value })} className={inputCls} /></Field>
        </div>
      );
    case "cards":
      return (
        <div className="grid gap-3">
          {b.cards.map((c, j) => (
            <div key={j} className="grid items-end gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <Field label={`Card ${j + 1}: front`}><input value={c.front} maxLength={150} onChange={(e) => onChange({ ...b, cards: b.cards.map((x, k) => (k === j ? { ...x, front: e.target.value } : x)) })} className={inputCls} /></Field>
              <Field label="Back"><input value={c.back} maxLength={500} onChange={(e) => onChange({ ...b, cards: b.cards.map((x, k) => (k === j ? { ...x, back: e.target.value } : x)) })} className={inputCls} /></Field>
              <Small label={`Remove card ${j + 1}`} disabled={b.cards.length < 2} onClick={() => onChange({ ...b, cards: b.cards.filter((_, k) => k !== j) })}>✕</Small>
            </div>
          ))}
          <div><Button variant="quiet" disabled={b.cards.length >= LIMITS.cards} onClick={() => onChange({ ...b, cards: [...b.cards, { front: "", back: "" }] })}>Add a card</Button></div>
        </div>
      );
    case "quiz":
      return (
        <div className="grid gap-3">
          <Field label="Question"><textarea value={b.question} maxLength={500} rows={2} onChange={(e) => onChange({ ...b, question: e.target.value })} className={inputCls} /></Field>
          <p className="text-sm text-slate-600">Tick the right answer. Tick more than one and learners choose all that apply.</p>
          {b.choices.map((c, j) => (
            <div key={j} className="flex items-center gap-2">
              <input type="checkbox" aria-label={`Answer ${j + 1} is right`} checked={b.correct.includes(j)} onChange={(e) => onChange({ ...b, correct: e.target.checked ? [...b.correct, j].sort((x, y) => x - y) : b.correct.filter((x) => x !== j) })} className="size-5 shrink-0 accent-emerald-700" />
              <input value={c} aria-label={`Answer ${j + 1}`} placeholder={`Answer ${j + 1}`} maxLength={LIMITS.short} onChange={(e) => onChange({ ...b, choices: b.choices.map((x, k) => (k === j ? e.target.value : x)) })} className={inputCls} />
              <Small label={`Remove answer ${j + 1}`} disabled={b.choices.length < 3} onClick={() => onChange({ ...b, choices: b.choices.filter((_, k) => k !== j), correct: b.correct.filter((x) => x !== j).map((x) => (x > j ? x - 1 : x)) })}>✕</Small>
            </div>
          ))}
          <div><Button variant="quiet" disabled={b.choices.length >= LIMITS.choices} onClick={() => onChange({ ...b, choices: [...b.choices, ""] })}>Add an answer</Button></div>
          <Field label="Why the right answer is right (shown after checking)"><textarea value={b.why ?? ""} maxLength={1000} rows={2} onChange={(e) => onChange({ ...b, why: e.target.value })} className={inputCls} /></Field>
        </div>
      );
    case "callout":
      return (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Kind of box">
            {TONES.map((t) => (
              <button key={t.tone} type="button" role="radio" aria-checked={b.tone === t.tone} onClick={() => onChange({ ...b, tone: t.tone as Tone })} className={`min-h-10 rounded-full px-4 font-semibold ${b.tone === t.tone ? "bg-drexel-navy text-white" : "bg-[#eef3f9] text-drexel-navy"}`}>{t.label}</button>
            ))}
          </div>
          <Field label="Title (optional)"><input value={b.title ?? ""} maxLength={150} onChange={(e) => onChange({ ...b, title: e.target.value })} className={inputCls} /></Field>
          <Field label="Text"><textarea value={b.text} maxLength={1500} rows={3} onChange={(e) => onChange({ ...b, text: e.target.value })} className={inputCls} /></Field>
        </div>
      );
    case "steps":
      return (
        <div className="grid gap-3">
          <Field label="Title (optional)"><input value={b.title ?? ""} maxLength={150} onChange={(e) => onChange({ ...b, title: e.target.value })} className={inputCls} /></Field>
          {b.steps.map((x, j) => (
            <div key={j} className="grid items-end gap-2 rounded-2xl bg-[#f7f9fc] p-3 sm:grid-cols-[1fr_2fr_auto]">
              <Field label={`Step ${j + 1}`}><input value={x.title} maxLength={150} onChange={(e) => onChange({ ...b, steps: b.steps.map((y, k) => (k === j ? { ...y, title: e.target.value } : y)) })} className={inputCls} /></Field>
              <Field label="What to do"><textarea value={x.text} maxLength={1500} rows={2} onChange={(e) => onChange({ ...b, steps: b.steps.map((y, k) => (k === j ? { ...y, text: e.target.value } : y)) })} className={inputCls} /></Field>
              <Small label={`Remove step ${j + 1}`} disabled={b.steps.length < 3} onClick={() => onChange({ ...b, steps: b.steps.filter((_, k) => k !== j) })}>✕</Small>
            </div>
          ))}
          <div><Button variant="quiet" disabled={b.steps.length >= 12} onClick={() => onChange({ ...b, steps: [...b.steps, { title: "", text: "" }] })}>Add a step</Button></div>
        </div>
      );
    case "sort":
      return (
        <div className="grid gap-3">
          <Field label="Instructions"><input value={b.prompt} maxLength={300} placeholder="For example: Who pays for it?" onChange={(e) => onChange({ ...b, prompt: e.target.value })} className={inputCls} /></Field>
          <div className="grid gap-2 sm:grid-cols-2">
            {b.groups.map((g, j) => (
              <div key={j} className="flex items-end gap-2">
                <Field label={`Group ${j + 1}`} className="flex-1"><input value={g} maxLength={60} onChange={(e) => onChange({ ...b, groups: b.groups.map((y, k) => (k === j ? e.target.value : y)) })} className={inputCls} /></Field>
                <Small label={`Remove group ${j + 1}`} disabled={b.groups.length < 3} onClick={() => onChange({ ...b, groups: b.groups.filter((_, k) => k !== j), items: b.items.filter((it) => it.group !== j).map((it) => ({ ...it, group: it.group > j ? it.group - 1 : it.group })) })}>✕</Small>
              </div>
            ))}
          </div>
          {b.groups.length < 4 && <div><Button variant="quiet" onClick={() => onChange({ ...b, groups: [...b.groups, ""] })}>Add a group</Button></div>}
          {b.items.map((it, j) => (
            <div key={j} className="flex items-end gap-2">
              <Field label={`Item ${j + 1}`} className="flex-1"><input value={it.text} maxLength={150} onChange={(e) => onChange({ ...b, items: b.items.map((y, k) => (k === j ? { ...y, text: e.target.value } : y)) })} className={inputCls} /></Field>
              <Field label="Belongs in">
                <select value={it.group} onChange={(e) => onChange({ ...b, items: b.items.map((y, k) => (k === j ? { ...y, group: Number(e.target.value) } : y)) })} className={inputCls}>
                  {b.groups.map((g, gi) => <option key={gi} value={gi}>{g || `Group ${gi + 1}`}</option>)}
                </select>
              </Field>
              <Small label={`Remove item ${j + 1}`} disabled={b.items.length < 3} onClick={() => onChange({ ...b, items: b.items.filter((_, k) => k !== j) })}>✕</Small>
            </div>
          ))}
          <div><Button variant="quiet" disabled={b.items.length >= 16} onClick={() => onChange({ ...b, items: [...b.items, { text: "", group: 0 }] })}>Add an item</Button></div>
        </div>
      );
    case "hotspots":
      return (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">{pick("image/jpeg,image/png,image/gif,image/webp", (f) => onChange({ ...b, file: f.id }))}</div>
          {act.error && <Notice>{act.error}</Notice>}
          {b.file ? (
            <>
              <p className="text-sm text-slate-600">Click the picture to add a numbered spot there.</p>
              <div
                className="relative cursor-crosshair overflow-hidden rounded-2xl"
                onClick={(e) => {
                  if (b.spots.length >= 12) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  onChange({ ...b, spots: [...b.spots, { x: Math.round(((e.clientX - r.left) / r.width) * 1000) / 10, y: Math.round(((e.clientY - r.top) / r.height) * 1000) / 10, title: "", text: "" }] });
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- lesson file served by the portal */}
                <img src={`/api/portal/advanced/training/files/${b.file}`} alt="" className="block w-full" />
                {b.spots.map((p, k) => (
                  <span key={k} style={{ left: `${p.x}%`, top: `${p.y}%` }} className="absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-drexel-gold font-bold text-drexel-navy shadow">{k + 1}</span>
                ))}
              </div>
            </>
          ) : null}
          <Field label="Describe the picture (for screen readers)"><input value={b.alt} maxLength={LIMITS.short} onChange={(e) => onChange({ ...b, alt: e.target.value })} className={inputCls} /></Field>
          {b.spots.map((p, j) => (
            <div key={j} className="grid items-end gap-2 rounded-2xl bg-[#f7f9fc] p-3 sm:grid-cols-[1fr_2fr_auto]">
              <Field label={`Spot ${j + 1}`}><input value={p.title} maxLength={150} onChange={(e) => onChange({ ...b, spots: b.spots.map((y, k) => (k === j ? { ...y, title: e.target.value } : y)) })} className={inputCls} /></Field>
              <Field label="What it is"><input value={p.text} maxLength={1000} onChange={(e) => onChange({ ...b, spots: b.spots.map((y, k) => (k === j ? { ...y, text: e.target.value } : y)) })} className={inputCls} /></Field>
              <Small label={`Remove spot ${j + 1}`} onClick={() => onChange({ ...b, spots: b.spots.filter((_, k) => k !== j) })}>✕</Small>
            </div>
          ))}
        </div>
      );
    case "scenario":
      return (
        <div className="grid gap-3">
          <Field label="The situation"><textarea value={b.prompt} maxLength={1000} rows={3} onChange={(e) => onChange({ ...b, prompt: e.target.value })} className={inputCls} /></Field>
          {b.choices.map((c, j) => (
            <div key={j} className="grid gap-2 rounded-2xl bg-[#f7f9fc] p-3 sm:grid-cols-[1fr_1.4fr_auto_auto] sm:items-end">
              <Field label={`Choice ${j + 1}`}><input value={c.text} maxLength={LIMITS.short} onChange={(e) => onChange({ ...b, choices: b.choices.map((x, k) => (k === j ? { ...x, text: e.target.value } : x)) })} className={inputCls} /></Field>
              <Field label="What happens"><input value={c.outcome} maxLength={1000} onChange={(e) => onChange({ ...b, choices: b.choices.map((x, k) => (k === j ? { ...x, outcome: e.target.value } : x)) })} className={inputCls} /></Field>
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={c.good} onChange={(e) => onChange({ ...b, choices: b.choices.map((x, k) => (k === j ? { ...x, good: e.target.checked } : x)) })} className="size-5 accent-emerald-700" />Good choice</label>
              <Small label={`Remove choice ${j + 1}`} disabled={b.choices.length < 3} onClick={() => onChange({ ...b, choices: b.choices.filter((_, k) => k !== j) })}>✕</Small>
            </div>
          ))}
          <div><Button variant="quiet" disabled={b.choices.length >= LIMITS.choices} onClick={() => onChange({ ...b, choices: [...b.choices, { text: "", outcome: "", good: false }] })}>Add a choice</Button></div>
        </div>
      );
  }
}
