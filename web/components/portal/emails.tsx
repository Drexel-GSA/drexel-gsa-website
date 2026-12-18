"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";
import { cdn, uploadImage } from "./website-parts";
import { blank, buildEmail, DEFAULT_LINKS, emailProblems, preset, type Block, type Email, type Row } from "@/lib/email";

const KEY = "gsa-email-draft-v1";
const KINDS: { kind: Block["kind"]; label: string }[] = [
  { kind: "title", label: "Section title" },
  { kind: "text", label: "Text" },
  { kind: "details", label: "Details (Date, Time…)" },
  { kind: "image", label: "Picture" },
  { kind: "button", label: "Button" },
  { kind: "divider", label: "Divider" },
];
const NAMES: Record<Block["kind"], string> = { title: "Section title", text: "Text", details: "Details", image: "Picture", button: "Button", divider: "Divider" };

function load(): Email | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Email) : null;
    return v && Array.isArray(v.blocks) ? v : null;
  } catch {
    return null;
  }
}

export function Emails() {
  // The portal only renders after sign-in in the browser, so reading the saved draft here is safe.
  const [email, setEmail] = useState<Email>(() => load() ?? preset("event"));
  const [copied, setCopied] = useState(false);
  const types = useLoad(() => api<{ projectId: string; dataset: string }>("/site/types"));

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(email));
    } catch {
      /* private mode: the draft just isn't remembered */
    }
  }, [email]);

  const links = useMemo(() => ({ ...DEFAULT_LINKS, site: typeof window === "undefined" ? DEFAULT_LINKS.site : window.location.origin.startsWith("https://") ? window.location.origin : DEFAULT_LINKS.site }), []);
  const html = useMemo(() => buildEmail(email, links), [email, links]);
  const problems = emailProblems(email);

  const set = (i: number, b: Block) => setEmail({ ...email, blocks: email.blocks.map((x, j) => (j === i ? b : x)) });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= email.blocks.length) return;
    const blocks = [...email.blocks];
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
    setEmail({ ...email, blocks });
  };
  const remove = (i: number) => setEmail({ ...email, blocks: email.blocks.filter((_, j) => j !== i) });
  const add = (kind: Block["kind"]) => setEmail({ ...email, blocks: [...email.blocks, blank(kind)] });
  const start = (kind: "event" | "newsletter") => {
    if (window.confirm("Start over? The email you're working on will be replaced.")) setEmail(preset(kind));
  };

  const fileName = `${(email.subject.trim() || "gsa-email").replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "gsa-email"}.html`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async () => {
    await navigator.clipboard.writeText(html);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-lg text-slate-700">
        Build a GSA email in the Communications template, then download the HTML and upload it in Maestro. Campus Resources and the footer are added to every email automatically and can not be changed here. Your work is saved in this browser as you type.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button variant="quiet" onClick={() => start("event")}>New event email</Button>
        <Button variant="quiet" onClick={() => start("newsletter")}>New monthly newsletter</Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_640px]">
        <div className="space-y-5">
          <Panel title="Subject and heading">
            <div className="grid gap-4">
              <Field label="Subject line (also the page title in Maestro)"><input className={inputCls} maxLength={150} value={email.subject} onChange={(e) => setEmail({ ...email, subject: e.target.value })} /></Field>
              <Field label="Heading in the navy bar under the banner"><input className={inputCls} maxLength={120} value={email.heading} onChange={(e) => setEmail({ ...email, heading: e.target.value })} /></Field>
            </div>
          </Panel>

          <AskAi email={email} onChange={setEmail} />

          {email.blocks.map((b, i) => (
            <section key={b.id} className="rounded-3xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-drexel-navy">{i + 1}. {NAMES[b.kind]}</h3>
                <div className="flex gap-1">
                  <Button variant="quiet" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</Button>
                  <Button variant="quiet" aria-label="Move down" disabled={i === email.blocks.length - 1} onClick={() => move(i, 1)}>↓</Button>
                  <Button variant="danger" onClick={() => remove(i)}>Remove</Button>
                </div>
              </div>
              <BlockEditor block={b} onChange={(nb) => set(i, nb)} projectId={types.data?.projectId} dataset={types.data?.dataset} />
            </section>
          ))}

          <div className="rounded-3xl border border-dashed border-slate-300 p-5">
            <p className="mb-3 font-semibold text-slate-700">Add a block</p>
            <div className="flex flex-wrap gap-2">
              {KINDS.map((k) => <Button key={k.kind} variant="quiet" onClick={() => add(k.kind)}>+ {k.label}</Button>)}
            </div>
          </div>
        </div>

        <div className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <div className="flex flex-wrap gap-3">
            <Button onClick={download}>Download HTML</Button>
            <Button variant="quiet" onClick={() => void copy()}>{copied ? "Copied" : "Copy HTML"}</Button>
          </div>
          {problems.length > 0 && (
            <Notice>
              <p className="font-semibold">Fix before sending:</p>
              <ul className="mt-1 list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
            </Notice>
          )}
          <iframe title="Email preview" sandbox="" srcDoc={html} className="h-[78vh] w-full rounded-2xl border border-slate-200 bg-white" />
          <p className="text-sm text-slate-600">In Maestro, create the email, choose to import or paste custom HTML, and upload {fileName}. Send yourself a test first.</p>
        </div>
      </div>
    </div>
  );
}

function BlockEditor({ block: b, onChange, projectId, dataset }: { block: Block; onChange: (b: Block) => void; projectId?: string; dataset?: string }) {
  const act = useAction();
  switch (b.kind) {
    case "title":
      return <Field label="Title (yellow on blue)"><input className={inputCls} maxLength={120} value={b.text} onChange={(e) => onChange({ ...b, text: e.target.value })} /></Field>;
    case "divider":
      return <p className="text-slate-600">A thin grey line between sections.</p>;
    case "button":
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Button text"><input className={inputCls} maxLength={60} value={b.label} onChange={(e) => onChange({ ...b, label: e.target.value })} /></Field>
          <Field label="Link (https:// or mailto:)"><input className={inputCls} value={b.url} onChange={(e) => onChange({ ...b, url: e.target.value })} /></Field>
        </div>
      );
    case "text":
      return (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[110px_1fr]">
            <Field label="Icon (optional)"><input className={inputCls} maxLength={4} value={b.icon} onChange={(e) => onChange({ ...b, icon: e.target.value })} /></Field>
            <Field label="Heading (optional)"><input className={inputCls} maxLength={120} value={b.heading} onChange={(e) => onChange({ ...b, heading: e.target.value })} /></Field>
          </div>
          <Field label="Text">
            <textarea className={`${inputCls} min-h-36`} value={b.body} onChange={(e) => onChange({ ...b, body: e.target.value })} />
          </Field>
          <p className="text-sm text-slate-600">**bold**, *italic*, [link text](https://…), and lines starting with a dash become bullets. A blank line starts a new paragraph.</p>
        </div>
      );
    case "details": {
      const setRow = (i: number, r: Row) => onChange({ ...b, rows: b.rows.map((x, j) => (j === i ? r : x)) });
      return (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[110px_1fr]">
            <Field label="Icon (optional)"><input className={inputCls} maxLength={4} value={b.icon} onChange={(e) => onChange({ ...b, icon: e.target.value })} /></Field>
            <Field label="Heading (optional)"><input className={inputCls} maxLength={120} value={b.heading} onChange={(e) => onChange({ ...b, heading: e.target.value })} /></Field>
          </div>
          {b.rows.map((r, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[180px_1fr_auto] sm:items-end">
              <Field label="Label"><input className={inputCls} maxLength={60} value={r.label} onChange={(e) => setRow(i, { ...r, label: e.target.value })} /></Field>
              <Field label="Value"><input className={inputCls} maxLength={300} value={r.value} onChange={(e) => setRow(i, { ...r, value: e.target.value })} /></Field>
              <Button variant="quiet" aria-label="Remove line" onClick={() => onChange({ ...b, rows: b.rows.filter((_, j) => j !== i) })}>✕</Button>
            </div>
          ))}
          <div><Button variant="quiet" onClick={() => onChange({ ...b, rows: [...b.rows, { label: "", value: "" }] })}>+ Add line</Button></div>
        </div>
      );
    }
    case "image":
      return (
        <div className="grid gap-4">
          {b.url.startsWith("https://") && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.url} alt={b.alt} className="max-h-56 rounded-2xl" />
          )}
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[#e6eef7] px-5 font-semibold text-drexel-navy hover:bg-[#d3e1f0]">
              {act.busy ? "Uploading…" : b.url ? "Replace picture" : "Upload picture"}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!projectId} onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f && projectId) act.run(async () => {
                  const id = await uploadImage(f);
                  const url = cdn(projectId, dataset ?? "production", id, 1128);
                  if (!url) throw new Error("The picture uploaded but its link couldn't be made.");
                  onChange({ ...b, url: url.replace("&auto=format", "&fm=jpg") });
                });
              }} />
            </label>
            <span className="text-sm text-slate-600">or paste a link below</span>
          </div>
          <Field label="Picture link (https://)"><input className={inputCls} value={b.url} onChange={(e) => onChange({ ...b, url: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <Field label="Describe the picture (for screen readers)"><input className={inputCls} maxLength={180} value={b.alt} onChange={(e) => onChange({ ...b, alt: e.target.value })} /></Field>
            <Field label="Width in px (max 564)"><input type="number" min={100} max={564} className={inputCls} value={b.width} onChange={(e) => onChange({ ...b, width: Number(e.target.value) })} /></Field>
          </div>
          <p className="text-sm text-slate-600">Uploaded pictures are public (they need to be, so email apps can show them). Location data is removed. Posters look best at 350 px.</p>
          {act.error && <Notice>{act.error}</Notice>}
        </div>
      );
  }
}

/** Fill-in notes for the AI. Anything left blank is skipped, never made up. */
export const NOTES: Record<"newsletter" | "event", string> = {
  newsletter: `Newsletter month: January
Opening note (optional): what's new this month, in a line or two

EVENT 1
Name:
Date:
Time:
Location:
What it is (a few lines, any wording):
Highlights (optional, one per line):
Link for RSVP/tickets (optional):

EVENT 2
Name:
Date:
Time:
Location:
What it is:
Link (optional):

(Copy an EVENT block for each extra event. Short ones can be just "Jan 22: Produce Pop-Up".)

Other updates (optional): housing news, deadlines, spotlights…
Contact for questions (optional, default dsogsa@drexel.edu):`,
  event: `Event name:
Date:
Time (start – end):
Location (with address):
Meeting point / departure (optional):
What it is (a few lines, any wording):
Highlights (optional, one per line):
Tickets: student price / guest price (optional):
Ticket or RSVP link (optional):
Sale dates (optional):
Important info (optional): waivers, guest policy, refunds, transportation
Contact for questions (optional, default dsogsa@drexel.edu):`,
};

const nextMonth = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const y = +p.year;
  const m = +p.month;
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

function AskAi({ email, onChange }: { email: Email; onChange: (e: Email) => void }) {
  const act = useAction();
  const [month, setMonth] = useState(nextMonth);
  const fromMonth = () =>
    act.run(async () => {
      const r = await api<{ email: Email; note: string; events?: string[] }>("/emails/ai", { method: "POST", body: { email, instruction: text, month } });
      setUndo(email);
      onChange(r.email);
      setNote(`Used ${r.events?.length ?? 0} website event${r.events?.length === 1 ? "" : "s"}: ${(r.events ?? []).join(", ")}. ${r.note || ""}`);
      setText("");
    });
  const [text, setText] = useState("");
  const [undo, setUndo] = useState<Email | null>(null);
  const [note, setNote] = useState("");
  const run = () =>
    act.run(async () => {
      const r = await api<{ email: Email; note: string; template: "newsletter" | "event" | null }>("/emails/ai", { method: "POST", body: { email, instruction: text } });
      setUndo(email);
      onChange(r.email);
      const used = r.template === "event" ? "Used the event template. " : r.template === "newsletter" ? "Used the newsletter template. " : "";
      setNote(`${used}${r.note || "Done."}`);
      setText("");
    });
  return (
    <section className="rounded-3xl border border-[#c9d8ea] bg-[#f1f6fc] p-5">
      <h3 className="font-semibold text-drexel-navy">Ask AI to edit this email</h3>
      <div className="mt-3 flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4">
        <Field label="Newsletter month"><input type="month" className={inputCls} value={month} disabled={act.busy} onChange={(e) => setMonth(e.target.value)} /></Field>
        <Button disabled={act.busy || !month} onClick={fromMonth}>{act.busy ? "Working…" : "Make newsletter from website events"}</Button>
        <p className="w-full text-sm text-slate-600">Uses every event published on the website that month. Anything you type in the box below is added as extra notes.</p>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Paste your notes and it picks the template for you: one event becomes an event email, several become the monthly newsletter. Or say what to change, e.g. &ldquo;fill this in from the details below&rdquo; or &ldquo;make the intro shorter&rdquo;. It only uses what you give it and never invents links or pictures. Always read it before sending.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-slate-700">Not sure what to paste?</span>
        <Button variant="quiet" disabled={act.busy} onClick={() => setText((t) => (t.trim() ? `${t.trim()}\n\n${NOTES.newsletter}` : NOTES.newsletter))}>Newsletter notes form</Button>
        <Button variant="quiet" disabled={act.busy} onClick={() => setText((t) => (t.trim() ? `${t.trim()}\n\n${NOTES.event}` : NOTES.event))}>Event notes form</Button>
      </div>
      <textarea className={`${inputCls} mt-3 min-h-64`} maxLength={12000} value={text} disabled={act.busy} onChange={(e) => setText(e.target.value)} placeholder="Winter Skate Night, Fri Jan 15 2027, 7 PM at Blue Cross RiverRink. $10 students, $15 guests. Tickets: https://…" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button disabled={act.busy || !text.trim()} onClick={run}>{act.busy ? "Working…" : "Apply with AI"}</Button>
        {undo && !act.busy && (
          <Button variant="quiet" onClick={() => { onChange(undo); setUndo(null); setNote("Undone."); }}>Undo AI change</Button>
        )}
        {note && !act.busy && <span className="text-sm text-slate-700">{note}</span>}
      </div>
      {act.error && <div className="mt-3"><Notice>{act.error}</Notice></div>}
    </section>
  );
}
