"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { api, ApiError, type Me } from "./api";
import { Icon } from "./icons";
import { toClipboard } from "./invite";
import {
  categoryLabel,
  citation,
  DOC_CATEGORIES,
  docHash,
  LIBRARY_LIMITS,
  parseSections,
  personalLink,
  readHash,
  searchSections,
  type DocSectionOut,
} from "./library-rules";
import { Button, Field, inputCls, Notice, Sheet, useAction, useLoad } from "./ui";

export type LibraryDoc = {
  id: number;
  slug: string;
  title: string;
  category: string;
  edition: string | null;
  summary: string | null;
  file_name: string | null;
  link: string | null;
  notion_url: string | null;
  sections: number;
  synced_at: string;
};
type SyncResult = { added: number; updated: number; removed: number; pending: number; problems?: string[]; at: string };
type ListReply = { connected: boolean; docs: LibraryDoc[]; last: SyncResult | null };
type SyncReply = { connected: boolean; ran: boolean; result?: SyncResult; error?: string };

const fileUrl = (d: LibraryDoc, download = false) => `/api/portal/advanced/library/${d.id}/file${download ? "?download=1" : ""}`;
const portalLink = (slug: string, anchor?: string) => `${window.location.origin}/portal/${docHash(slug, anchor)}`;

function syncNote(r: SyncReply) {
  if (r.error) return `Couldn’t sync: ${r.error}`;
  if (!r.ran || !r.result) return "Synced in the last two minutes. Try again shortly.";
  const { added, updated, removed, pending } = r.result;
  const parts = [added && `${added} new`, updated && `${updated} changed`, removed && `${removed} removed`].filter(Boolean);
  const problems = r.result.problems ?? [];
  return `${parts.length ? `Synced from Notion: ${parts.join(", ")}.` : "Up to date with Notion."}${pending ? ` ${pending} more on the next sync.` : ""}${problems.length ? ` ${problems.length} couldn’t be read: ${problems.join("; ")}` : ""}`;
}

async function sendFile(id: number, file: File) {
  const res = await fetch(`/api/portal/advanced/library/${id}/file`, { method: "POST", body: file, headers: { "content-type": file.type || "application/octet-stream", "x-file-name": encodeURIComponent(file.name) }, credentials: "same-origin" });
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `The file couldn’t be saved (${res.status}).`);
}

const tooBig = (f: File | null) => Boolean(f && f.size > LIBRARY_LIMITS.file);

function useHash() {
  const [hash, setHash] = useState(() => readHash(window.location.hash));
  useEffect(() => {
    const read = () => setHash(readHash(window.location.hash));
    window.addEventListener("hashchange", read);
    window.addEventListener("popstate", read);
    window.addEventListener("portal:hash", read);
    return () => {
      window.removeEventListener("hashchange", read);
      window.removeEventListener("popstate", read);
      window.removeEventListener("portal:hash", read);
    };
  }, []);
  return hash;
}

/** Documents: the constitution, bylaws, policies and guides from the Notion Docs database. */
export function Library({ me }: { me: Me }) {
  const admin = me.role === "admin";
  const list = useLoad(() => api<ListReply>("/library"));
  const { slug, anchor } = useHash();
  const [sync, setSync] = useState<{ busy: boolean; note: string | null }>({ busy: false, note: null });
  const [adding, setAdding] = useState<File | null | false>(false);
  const [dragging, setDragging] = useState(false);

  const askSync = (now: boolean) =>
    api<SyncReply>(`/library/sync${now && admin ? "?now=1" : ""}`, { method: "POST" }).then((r) => {
      if (r.result && r.result.added + r.result.updated + r.result.removed > 0) list.reload();
      // Large imports come in over a few syncs: keep going while Notion has more.
      if (r.result?.pending && now) setTimeout(() => askSync(true).then((n) => setSync({ busy: false, note: syncNote(n) })).catch(() => {}), 500);
      return r;
    });
  useEffect(() => {
    askSync(false).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const syncNow = () => {
    setSync({ busy: true, note: null });
    askSync(true)
      .then((r) => setSync({ busy: false, note: syncNote(r) }))
      .catch((e: unknown) => setSync({ busy: false, note: `Couldn’t sync: ${e instanceof Error ? e.message : String(e)}` }));
  };

  if (list.error) return <Notice>{list.error}</Notice>;
  if (!list.data) return <p role="status" className="text-slate-600">Loading documents…</p>;
  const { docs, connected } = list.data;
  const open = slug ? docs.find((d) => d.slug === slug) : undefined;
  if (slug && open) return <Reader key={open.id + open.synced_at} doc={open} anchor={anchor} admin={admin} connected={connected} onChanged={list.reload} />;

  const drop = admin && connected
    ? {
        onDragOver: (e: DragEvent) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setDragging(true);
          }
        },
        onDragLeave: (e: DragEvent) => e.currentTarget === e.target && setDragging(false),
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files[0];
          if (f) setAdding(f);
        },
      }
    : {};

  return (
    <div {...drop} className={`relative space-y-8 rounded-3xl ${dragging ? "outline-4 outline-offset-8 outline-drexel-gold outline-dashed" : ""}`}>
      {slug && !open && <Notice>That document isn’t in the library any more. It may have been removed or renamed in Notion.</Notice>}
      {!connected && <Notice>Documents come from the Notion Docs database, and this copy of the portal isn’t connected to it. {docs.length ? "These are the last copies it saw." : ""}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto max-w-2xl text-slate-700">The constitution, bylaws, policies and guides. Open one to read it, search it, or copy a link to one section, like §3.1.</p>
        {connected && (
          <div className="flex flex-wrap items-center gap-3">
            {sync.note && <p role="status" className="text-sm text-slate-600">{sync.note}</p>}
            <Button variant="quiet" disabled={sync.busy} onClick={syncNow}>{sync.busy ? "Syncing…" : "Sync with Notion"}</Button>
          </div>
        )}
        {admin && connected && <Button className="gap-2" onClick={() => setAdding(null)}><Icon name="plus" />Add a document</Button>}
      </div>

      {!docs.length ? (
        <div className="rounded-3xl bg-[#f2f5f9] p-8 text-center">
          <p className="text-xl font-semibold text-drexel-navy">No documents yet</p>
          <p className="mt-2 text-slate-700">{admin ? "Add the constitution and bylaws first: drop the PDF here, or use Add a document." : "Documents the President or EVP add will show here."}</p>
        </div>
      ) : (
        DOC_CATEGORIES.filter((c) => docs.some((d) => d.category === c.key)).map((c) => (
          <section key={c.key}>
            <h2 className="mb-3 text-[1.4rem] font-semibold text-drexel-navy">{c.label}</h2>
            <ul className="grid gap-4 md:grid-cols-2">
              {docs.filter((d) => d.category === c.key).map((d) => (
                <li key={d.id}>
                  <a href={docHash(d.slug)} className="flex h-full items-start gap-4 rounded-3xl bg-drexel-navy p-6 text-white transition-colors hover:bg-drexel-blue">
                    <Icon name="library" className="mt-1 size-7" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xl font-semibold">{d.title}</span>
                      {d.edition && <span className="block text-slate-200">{d.edition}</span>}
                      {d.summary && <span className="mt-2 block text-slate-200">{d.summary}</span>}
                      <span className="mt-3 block text-sm text-slate-300">{[d.sections > 1 ? `${d.sections} sections` : null, d.file_name ? `File: ${d.file_name}` : null, d.link ? `Link: ${new URL(d.link).hostname.replace(/^www\./, "")}` : null].filter(Boolean).join(" · ") || "Text only"}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {admin && connected && <p className="text-sm text-slate-600">Tip: drag a file onto this page to add it. Files go to the Docs database in Notion (up to 5 MB each); edit a document’s wording there, then sync.</p>}
      {adding !== false && <AddDoc file={adding} onClose={() => setAdding(false)} onAdded={(d) => { setAdding(false); list.reload(); window.location.hash = docHash(d.slug); }} />}
    </div>
  );
}

function AddDoc({ file: dropped, onClose, onAdded }: { file: File | null; onClose: () => void; onAdded: (d: LibraryDoc) => void }) {
  const [file, setFile] = useState<File | null>(dropped);
  const [title, setTitle] = useState(() => (dropped ? dropped.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim() : ""));
  const [category, setCategory] = useState("governing");
  const [edition, setEdition] = useState("");
  const [summary, setSummary] = useState("");
  const [link, setLink] = useState("");
  const [text, setText] = useState("");
  const act = useAction();
  const sections = useMemo(() => (text.trim() ? parseSections(text) : []), [text]);
  const numbered = sections.filter((s) => s.ref).length;

  const save = () =>
    act.run(async () => {
      if (tooBig(file)) throw new Error("That file is over 5 MB, Notion’s limit. Compress the PDF first.");
      const { doc } = await api<{ doc: LibraryDoc }>("/library", { method: "POST", body: { title, category, edition, summary, link, text } });
      if (file) await sendFile(doc.id, file).catch((e: unknown) => { throw new Error(`The document was added, but its file wasn’t: ${e instanceof Error ? e.message : String(e)} Open it and use Replace the file.`); });
      return doc;
    }, onAdded);

  return (
    <Sheet label="Add a document" onClose={onClose} guard={() => !act.busy}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">Add a document</h2>
        <p className="text-slate-700">It goes into the Docs database in Notion. Everyone on the board can read it here.</p>
        <Field label="Title"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIBRARY_LIMITS.title} placeholder="GSA Bylaws and Constitution" /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Type">
            <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>{DOC_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
          </Field>
          <Field label="Edition (optional)"><input className={inputCls} value={edition} onChange={(e) => setEdition(e.target.value)} maxLength={60} placeholder="2026–2027" /></Field>
        </div>
        <Field label="Summary (optional)"><input className={inputCls} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={500} placeholder="How the GSA is organised, who does what, and how money is allocated." /></Field>
        <Field label="Link (optional: SharePoint, DragonLink or a form, instead of or as well as a file)">
          <input type="url" className={inputCls} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://drexel0.sharepoint.com/…" />
        </Field>
        {personalLink(link) && <p className="text-sm font-semibold text-amber-900">That’s a personal OneDrive link: it stops working when its owner leaves Drexel. A GSA SharePoint link is safer.</p>}
        <Field label="File (PDF, Word, PowerPoint, Excel or a picture, up to 5 MB)">
          <input type="file" className={`${inputCls} py-2.5`} accept=".pdf,.docx,.pptx,.xlsx,.jpg,.jpeg,.png,.gif,.webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        {file && <p className={`text-sm ${tooBig(file) ? "font-semibold text-red-800" : "text-slate-600"}`}>{file.name}{tooBig(file) ? ": over 5 MB, Notion’s limit. Compress it first." : ""}</p>}
        <Field label="The document’s text (optional, for section links and search)">
          <textarea className={`${inputCls} min-h-48 font-mono text-sm`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Open the PDF, press Ctrl+A then Ctrl+C, and paste it here." />
        </Field>
        {text.trim() && (
          <div className="rounded-2xl bg-[#f2f5f9] p-4">
            <p className="font-semibold text-drexel-navy">{numbered ? `Found ${numbered} numbered sections.` : "No numbered sections found: it will be kept as one section."} Each becomes a heading in the Notion page.</p>
            <ol className="mt-2 max-h-48 overflow-y-auto text-sm text-slate-700">
              {sections.slice(0, 120).map((s, i) => <li key={i} style={{ paddingLeft: `${(s.depth - 1) * 1}rem` }}>{s.ref && <span className="font-semibold">§{s.ref} </span>}{s.title}</li>)}
            </ol>
          </div>
        )}
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={act.busy || !title.trim() || tooBig(file)} onClick={save}>{act.busy ? "Adding to Notion…" : "Add the document"}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Sheet>
  );
}

function Paragraphs({ body }: { body: string }) {
  const out: ReactNode[] = [];
  let list: { text: string; sub: boolean }[] = [];
  const flush = () => {
    if (!list.length) return;
    out.push(
      <ul key={out.length} className="space-y-1.5">
        {list.map((l, i) => <li key={i} className={`relative ${l.sub ? "pl-12 before:left-6 before:content-['◦']" : "pl-6 before:left-1 before:content-['•']"} before:absolute before:text-drexel-blue`}>{l.text}</li>)}
      </ul>,
    );
    list = [];
  };
  for (const p of body.split("\n\n")) {
    if (p.startsWith("• ") || p.startsWith("◦ ")) list.push({ text: p.slice(2), sub: p.startsWith("◦") });
    else {
      flush();
      out.push(<p key={out.length}>{p}</p>);
    }
  }
  flush();
  return <div className="space-y-3 text-[1.05rem] leading-relaxed text-slate-800">{out}</div>;
}

function Reader({ doc, anchor, admin, connected, onChanged }: { doc: LibraryDoc; anchor: string | null; admin: boolean; connected: boolean; onChanged: () => void }) {
  const data = useLoad(() => api<{ sections: DocSectionOut[] }>(`/library/${doc.id}`), String(doc.id));
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const act = useAction();
  const fileInput = useRef<HTMLInputElement>(null);
  const sections = useMemo(() => data.data?.sections ?? [], [data.data]);
  const hits = useMemo(() => searchSections(sections, query), [sections, query]);

  useEffect(() => {
    if (anchor && data.data) document.getElementById(`s-${anchor}`)?.scrollIntoView({ block: "start" });
  }, [anchor, data.data]);

  const goTo = (a: string) => {
    history.replaceState(null, "", docHash(doc.slug, a));
    document.getElementById(`s-${a}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const copy = async (what: string, text: string) => {
    if (await toClipboard(text)) {
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 2000);
    }
  };
  const replaceFile = (f: File | undefined) =>
    f && act.run(async () => {
      if (tooBig(f)) throw new Error("That file is over 5 MB, Notion’s limit. Compress it first.");
      await sendFile(doc.id, f);
    }, onChanged);
  const remove = () =>
    window.confirm(`Remove “${doc.title}”? It moves to Notion’s trash, where it can be restored for 30 days.`) &&
    act.run(() => api(`/library/${doc.id}`, { method: "DELETE" }), () => {
      window.location.hash = "library";
      onChanged();
    });

  return (
    <div>
      <a href="#library" className="inline-flex min-h-11 items-center gap-2 font-semibold text-drexel-blue hover:underline"><Icon name="arrow" className="size-4 rotate-180" />All documents</a>
      <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="mr-auto min-w-0">
          <p className="text-sm font-semibold tracking-wide text-slate-600 uppercase">{categoryLabel(doc.category)}{doc.edition ? ` · ${doc.edition}` : ""}</p>
          <h2 className="text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)] leading-tight font-semibold text-drexel-navy">{doc.title}</h2>
          {doc.summary && <p className="mt-1 max-w-3xl text-slate-700">{doc.summary}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {doc.file_name && <a className="inline-flex min-h-11 items-center gap-2 rounded-full bg-drexel-navy px-5 font-semibold text-white hover:bg-drexel-blue" href={fileUrl(doc)} target="_blank" rel="noreferrer"><Icon name="out" />Open the file</a>}
          {doc.file_name && <a className="inline-flex min-h-11 items-center rounded-full bg-[#e6eef7] px-5 font-semibold text-drexel-navy hover:bg-[#d3e1f0]" href={fileUrl(doc, true)}>Download</a>}
          {doc.link && <a className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-semibold ${doc.file_name ? "bg-[#e6eef7] text-drexel-navy hover:bg-[#d3e1f0]" : "bg-drexel-navy text-white hover:bg-drexel-blue"}`} href={doc.link} target="_blank" rel="noreferrer"><Icon name="out" />Open the link</a>}
          <Button variant="quiet" onClick={() => copy("doc", portalLink(doc.slug))}>{copied === "doc" ? "Link copied" : "Copy link"}</Button>
        </div>
      </div>

      {admin && connected && (
        <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl bg-[#f2f5f9] p-3">
          <span className="px-2 text-sm font-semibold text-slate-600">Admin</span>
          <Button variant="quiet" onClick={() => setEditing(true)}>Edit details</Button>
          <Button variant="quiet" disabled={act.busy} onClick={() => fileInput.current?.click()}>{act.busy ? "Working…" : doc.file_name ? "Replace the file" : "Add the file"}</Button>
          <input ref={fileInput} type="file" hidden accept=".pdf,.docx,.pptx,.xlsx,.jpg,.jpeg,.png,.gif,.webp" onChange={(e) => replaceFile(e.target.files?.[0])} />
          {doc.notion_url && <a className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold text-drexel-blue hover:underline" href={doc.notion_url} target="_blank" rel="noreferrer">Edit the text in Notion<Icon name="out" className="size-4" /></a>}
          <Button variant="danger" className="ml-auto" disabled={act.busy} onClick={remove}>Remove</Button>
        </div>
      )}
      {admin && personalLink(doc.link) && (
        <p className="mt-3 rounded-2xl bg-amber-100 px-4 py-3 text-amber-950">This link is in someone’s personal OneDrive, so it stops working when they leave Drexel. Move the file to the GSA SharePoint site, then put the new link here with Edit details.</p>
      )}
      {act.error && <div className="mt-3"><Notice>{act.error}</Notice></div>}
      {data.error && <div className="mt-6"><Notice>{data.error}</Notice></div>}

      {data.data && !sections.length && (
        <p className="mt-8 rounded-3xl bg-[#f2f5f9] p-6 text-slate-700">This document has no text in the portal yet{doc.file_name ? ", only its file" : doc.link ? ", only its link" : ""}. {admin ? "Paste its text into the Notion page, one heading per section (for example “3.1 President”), then sync." : ""}</p>
      )}

      {sections.length > 0 && (
        <div className="mt-8 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10">
          <nav aria-label="Contents" className="mb-6 lg:sticky lg:top-6 lg:mb-0 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
            <label className="block">
              <span className="sr-only">Search this document</span>
              <input type="search" className={`${inputCls} mt-0`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search this document" />
            </label>
            {query.trim() ? (
              <ul className="mt-3 space-y-1" aria-live="polite">
                {!hits.length && <li className="px-2 text-sm text-slate-600">Nothing matches.</li>}
                {hits.map((h) => {
                  const a = sections[h.index].anchor;
                  return (
                    <li key={a}>
                      <button type="button" className="w-full rounded-xl px-2 py-2 text-left hover:bg-[#e9eff6]" onClick={() => goTo(a)}>
                        <span className="block font-semibold text-drexel-navy">{h.ref && `§${h.ref} `}{h.title}</span>
                        <span className="block text-sm text-slate-600">{h.snippet}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <details className="mt-3 lg:open:block" open>
                <summary className="min-h-11 cursor-pointer py-2 font-semibold text-drexel-navy lg:hidden">Contents</summary>
                <ol className="space-y-0.5 text-[0.95rem]">
                  {sections.map((s) => (
                    <li key={s.anchor}>
                      <button type="button" onClick={() => goTo(s.anchor)} style={{ paddingLeft: `${0.5 + (s.depth - 1) * 0.9}rem` }} className={`block min-h-9 w-full rounded-lg py-1 pr-2 text-left hover:bg-[#e9eff6] ${s.depth === 1 ? "font-semibold text-drexel-navy" : "text-slate-700"} ${anchor === s.anchor ? "bg-[#e9eff6]" : ""}`}>
                        {s.ref && <span className="tabular-nums">{s.ref} </span>}{s.title}
                      </button>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </nav>

          <article className="min-w-0 space-y-2">
            {sections.map((s) => {
              const H = s.depth === 1 ? "h3" : "h4";
              return (
                <section key={s.anchor} id={`s-${s.anchor}`} className={`scroll-mt-6 rounded-3xl p-5 ${anchor === s.anchor ? "bg-amber-50 ring-2 ring-drexel-gold" : ""}`}>
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <H className={`mr-auto font-semibold text-drexel-navy ${s.depth === 1 ? "text-[1.6rem]" : "text-[1.25rem]"}`}>{s.ref && <span className="text-drexel-blue">§{s.ref} </span>}{s.title}</H>
                    <span className="flex gap-1 text-sm">
                      <button type="button" className="min-h-9 rounded-full px-3 font-semibold text-drexel-blue hover:bg-[#e9eff6]" onClick={() => copy(`l-${s.anchor}`, portalLink(doc.slug, s.anchor))}>{copied === `l-${s.anchor}` ? "Copied" : "Copy link"}</button>
                      <button type="button" className="min-h-9 rounded-full px-3 font-semibold text-drexel-blue hover:bg-[#e9eff6]" onClick={() => copy(`c-${s.anchor}`, `${citation(doc, s)}: ${portalLink(doc.slug, s.anchor)}`)}>{copied === `c-${s.anchor}` ? "Copied" : "Cite"}</button>
                    </span>
                  </div>
                  {s.body && <div className="mt-3"><Paragraphs body={s.body} /></div>}
                </section>
              );
            })}
          </article>
        </div>
      )}
      {editing && <EditDoc doc={doc} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged(); }} />}
    </div>
  );
}

function EditDoc({ doc, onClose, onSaved }: { doc: LibraryDoc; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ title: doc.title, category: doc.category, edition: doc.edition ?? "", summary: doc.summary ?? "", link: doc.link ?? "" });
  const act = useAction();
  return (
    <Sheet label="Edit details" onClose={onClose}>
      <div className="space-y-5 p-6 sm:p-8">
        <h2 className="text-[1.8rem] font-semibold text-drexel-navy">Edit details</h2>
        <p className="text-slate-700">Saved to Notion too. To change the wording, edit the page in Notion, then sync.</p>
        <Field label="Title"><input className={inputCls} value={v.title} maxLength={LIBRARY_LIMITS.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Type"><select className={inputCls} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>{DOC_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
          <Field label="Edition"><input className={inputCls} value={v.edition} maxLength={60} onChange={(e) => setV({ ...v, edition: e.target.value })} /></Field>
        </div>
        <Field label="Summary"><input className={inputCls} value={v.summary} maxLength={500} onChange={(e) => setV({ ...v, summary: e.target.value })} /></Field>
        <Field label="Link"><input type="url" className={inputCls} value={v.link} onChange={(e) => setV({ ...v, link: e.target.value })} placeholder="https://…" /></Field>
        {act.error && <Notice>{act.error}</Notice>}
        <div className="flex gap-3">
          <Button disabled={act.busy || !v.title.trim()} onClick={() => act.run(() => api(`/library/${doc.id}`, { method: "PATCH", body: v }), onSaved)}>{act.busy ? "Saving…" : "Save"}</Button>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Sheet>
  );
}
