"use client";

import { useState } from "react";
import { api, type Me, shrinkPhoto } from "./api";
import { Icon } from "./icons";
import { Button, Chip, Field, inputCls, Notice, Panel, Sheet, td, th, useAction, useLoad } from "./ui";
import { cdn, fromLocal, ImagePicker, type Img, nice, Team, toLocal } from "./website-parts";

type Opt = string | { value: string; label: string };
type FieldSpec = {
  name: string; label: string; kind: string; help?: string; max?: number; required?: boolean; options?: Opt[];
  to?: string; fields?: FieldSpec[]; maxItems?: number; showIf?: { field: string; equals: string | boolean }; readOnly?: boolean;
};
type Section = { id: string; label: string; one: string; singleton?: string; titleField: string; edit: string; publish: string; twoAdmins?: boolean; fields: FieldSpec[]; mayEdit: boolean; mayPublish: boolean };
type Types = { projectId: string; dataset: string; sections: Section[] };
type Row = { id: string; title: string; when: string | null; status: string | null; dates: number; live: boolean; draft: boolean; owner: string | null; inReview: boolean; canEdit: boolean };
type DocView = { id: string; rev: string | null; hasDraft: boolean; isLive: boolean; inReview: boolean; reviewId: number | null; reviewNote: string | null; owner: string | null; canEdit: boolean; canPublish: boolean; problems: string[]; slug: string | null; values: Record<string, unknown> };
type Review = { id: number; doc_id: string; section: string; title: string; note: string | null; requested_by: string | null };
type Ctx = { projectId: string; dataset: string; section: Section; disabled: boolean; uploadBusy?: (busy:boolean)=>void; };

const opts = (o: Opt[] = []) => o.map((x) => (typeof x === "string" ? { value: x, label: x } : x));
const q = (s: Section) => `section=${encodeURIComponent(s.id)}`;

// ---- Section list ------------------------------------------------------------------------------------------

export function Website({ me }: { me: Me }) {
  const types = useLoad(() => api<Types>("/site/types"));
  const [section, setSection] = useState("event");
  if (types.error) return <Notice>{types.error}</Notice>;
  if (!types.data) return <p role="status">Loading…</p>;
  const groups = [["event", "newsletter", "announcement", "recap"], ["aboutPage", "getInvolvedPage", "alumniPage", "boardTerm", "team", "resource", "organization", "governingDocument"], ["siteSettings", "seoSettings"]];
  const label = (id: string) => (id === "team" ? "Board profiles (sync)" : types.data!.sections.find((s) => s.id === id)?.label ?? id);
  const current = types.data.sections.find((s) => s.id === section);
  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav aria-label="Website sections" className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        {groups.map((g, i) => (
          <ul key={i} className="space-y-1 rounded-3xl bg-[#f2f5f9] p-2">
            {g.map((id) => (
              <li key={id}>
                <button type="button" aria-current={section === id ? "page" : undefined} onClick={() => setSection(id)} className={`flex min-h-11 w-full items-center rounded-2xl px-4 text-left font-semibold ${section === id ? "bg-drexel-navy text-white" : "text-drexel-navy hover:bg-white"}`}>
                  {label(id)}
                </button>
              </li>
            ))}
          </ul>
        ))}
        <p className="px-2 text-sm text-slate-600">Edits are saved as drafts. Communications or an admin publishes; the site updates in a few minutes.</p>
      </nav>
      <div className="min-w-0">
        {section === "team" ? <Team me={me} /> : current && <SectionView key={current.id} s={current} types={types.data} />}
      </div>
    </div>
  );
}

function SectionView({ s, types }: { s: Section; types: Types }) {
  const list = useLoad(() => api<{ docs: Row[] }>(`/site/docs?${q(s)}`));
  const reviews = useLoad(() => api<{ reviews: Review[] }>("/site/reviews"));
  const [open, setOpen] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const refresh = () => { list.reload(); reviews.reload(); };
  const waiting = (reviews.data?.reviews ?? []).filter((r) => r.section === s.id);

  if (s.singleton) {
    return <DocEditor key={s.singleton} s={s} id={s.singleton} types={types} inline onClose={refresh} />;
  }
  const docs = (list.data?.docs ?? []).filter((d) => !find || d.title.toLowerCase().includes(find.toLowerCase()));
  return (
    <div className="space-y-6">
      {s.mayPublish && !!waiting.length && (
        <Panel title="Waiting for you to publish">
          <ul className="space-y-2">
            {waiting.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4">
                <span><strong>{r.title}</strong> <span className="text-sm text-slate-600">from {r.requested_by ?? "a board member"}{r.note ? `: "${r.note}"` : ""}</span></span>
                <Button onClick={() => setOpen(r.doc_id)}>Review</Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title={s.label} actions={s.mayEdit && <Button onClick={() => setOpen("new")}><Icon name="plus" className="mr-1.5 size-4" />New {s.one}</Button>}>
        <input aria-label={`Search ${s.label}`} className={`${inputCls} mt-0! mb-4 max-w-xs`} placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} />
        {list.error && <Notice>{list.error}</Notice>}
        {!list.data ? <p role="status">Loading…</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem]">
              <thead><tr><th className={th}>Name</th><th className={th}>Date</th><th className={th}>State</th>{s.id === "event" && <th className={th}>Department</th>}</tr></thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td className={td}>
                      <button type="button" className="text-left font-semibold text-drexel-blue hover:underline" onClick={() => setOpen(d.id)}>{d.title}</button>
                      {d.dates > 1 && <span className="ml-2 text-sm text-slate-600">{d.dates} dates</span>}
                    </td>
                    <td className={td}>{d.when ? (d.when.length === 10 ? d.when : nice(d.when)) : "—"}</td>
                    <td className={`${td} space-x-1`}>
                      {d.status && d.status !== "scheduled" && <Chip value="overdue" label={d.status} />}
                      {d.live ? <Chip value="approved" label="Live" /> : <Chip value="declined" label="Not live" />}
                      {d.draft && <Chip value="new" label={d.inReview ? "In review" : "Draft"} />}
                    </td>
                    {s.id === "event" && <td className={td}>{d.owner ?? "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {!docs.length && <p className="py-6 text-slate-600">Nothing here yet.</p>}
          </div>
        )}
      </Panel>
      {open && <DocEditor s={s} id={open} types={types} onClose={() => { setOpen(null); refresh(); }} onCreated={setOpen} />}
    </div>
  );
}

// ---- Editor -------------------------------------------------------------------------------------------------

function emptyValue(f: FieldSpec): unknown {
  switch (f.kind) {
    case "bool": return false;
    case "images": case "links": case "list": case "refs": case "tags": return [];
    case "image": case "file": case "link": return null;
    case "object": return Object.fromEntries((f.fields ?? []).map((x) => [x.name, emptyValue(x)]));
    default: return "";
  }
}

/** How a page looks in Google search results, updated as you type. */
function SearchPreview({ s, vals }: { s: Section; vals: Record<string, unknown> }) {
  const seo = (vals.seo ?? {}) as { title?: string; description?: string; noindex?: boolean };
  const str = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  let title = "", description = "", path = "/";
  if (s.id === "seoSettings") {
    const home = (vals.home ?? {}) as { title?: string; description?: string };
    title = str(home.title) || str(vals.siteName) || "Drexel Graduate Student Association";
    description = str(home.description) || str(vals.defaultDescription);
  } else if ("seo" in vals) {
    const base = str(vals[s.titleField]);
    title = str(seo.title) || (base ? `${base} | Drexel GSA` : "");
    description = str(seo.description) || str(vals.summary) || str(vals.intro);
    path = s.id === "event" ? `/events/${str(vals.slug) || "…"}/` : s.id === "aboutPage" ? "/about/" : s.id === "getInvolvedPage" ? "/get-involved/" : s.id === "alumniPage" ? "/alumni/" : "/";
  } else return null;
  const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
  const tLen = title.length, dLen = description.length;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="mb-2 text-sm font-semibold text-slate-600">Google preview{seo.noindex ? " (hidden from search engines)" : ""}</p>
      <div className="max-w-[600px] font-[arial,sans-serif]">
        <p className="text-sm text-[#202124]">drexelgsa.pages.dev <span className="text-[#4d5156]">› {path.split("/").filter(Boolean).join(" › ")}</span></p>
        <p className="mt-0.5 text-xl leading-snug text-[#1a0dab]">{cut(title || "Add a title", 60)}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-[#4d5156]">{cut(description || "Add a description so Google doesn't pick random text from the page.", 158)}</p>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Title {tLen} characters {tLen > 60 ? "(Google may cut it off)" : tLen && tLen < 30 ? "(could say more)" : "✓"} · Description {dLen} characters {dLen > 158 ? "(Google may cut it off)" : dLen && dLen < 70 ? "(a bit short)" : dLen ? "✓" : ""}. Google sometimes rewrites these; good ones are kept more often.
      </p>
    </div>
  );
}

function DocEditor({ s, id, types, onClose, onCreated, inline }: { s: Section; id: string; types: Types; onClose: () => void; onCreated?: (id: string) => void; inline?: boolean }) {
  const isNew = id === "new";
  const loaded = useLoad(() => (isNew ? Promise.resolve(null) : api<{ doc: DocView }>(`/site/docs/${id}?${q(s)}`)), id);
  const [values, setValues] = useState<Record<string, unknown> | null>(null);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction();
  const view = loaded.data?.doc ?? null;
  const base = view?.values ?? (isNew ? Object.fromEntries(s.fields.map((f) => [f.name, emptyValue(f)])) : null);
  const vals = values ?? base;
  const editable = isNew ? s.mayEdit : !!view?.canEdit;
  const set = (name: string, v: unknown) => { setValues(prev => ({ ...(prev ?? vals!), [name]: v })); setDirty(true); setMsg(null); };
  const ctx: Ctx = { projectId: types.projectId, dataset: types.dataset, section: s, disabled: !editable, uploadBusy:setUploading };

  const body = () => {
    if (loaded.error) return <Notice>{loaded.error}</Notice>;
    if (!vals) return <p role="status">Loading…</p>;
    const repeats = Array.isArray(vals.dates) && (vals.dates as unknown[]).length > 0;
    const visible = (f: FieldSpec) => !f.showIf || (f.showIf.field === "$repeats" ? repeats === f.showIf.equals : vals[f.showIf.field] === f.showIf.equals);
    const save = () => act.run(async () => {
      if (isNew) {
        const r = await api<{ id: string }>(`/site/docs?${q(s)}`, { method: "POST", body: { values: vals } });
        setDirty(false);
        onCreated?.(r.id);
        return;
      }
      const r = await api<{ doc: DocView }>(`/site/docs/${id}?${q(s)}`, { method: "PUT", body: { rev: view?.rev ?? null, values: vals } });
      setValues(null); setDirty(false); loaded.reload();
      setMsg(r.doc.problems.length ? "Draft saved. Fix the items below before it can go live." : "Draft saved.");
    });
    const publish = () => act.run(() => api(`/site/docs/${id}/publish?${q(s)}`, { method: "POST", body: { rev: view?.rev } }), () => { setMsg("Published. The website updates in a few minutes."); loaded.reload(); });
    const review = () => act.run(() => api(`/site/docs/${id}/review?${q(s)}`, { method: "POST", body: {} }), () => setMsg("Sent for review."));
    const sendBack = () => {
      const note = window.prompt("What should they change? (they'll get this note)");
      if (note?.trim()) act.run(() => api("/site/reviews", { method: "PATCH", body: { id: view?.reviewId, note: note.trim() } }), () => { setMsg("Sent back with your note."); loaded.reload(); });
    };
    const discard = () => window.confirm("Throw away the unpublished changes? The live version stays.") && act.run(() => api(`/site/docs/${id}?${q(s)}`, { method: "DELETE" }), () => { setValues(null); loaded.reload(); setMsg("Draft discarded."); });
    const title = String(vals[s.titleField] ?? "") || (isNew ? `New ${s.one}` : s.label);
    return (
      <div className="space-y-6">
        <header>
          <p className="text-sm font-semibold text-slate-600">{isNew ? `New ${s.one}` : [view?.isLive ? "Live on the website" : "Not on the website yet", view?.hasDraft ? "has unpublished changes" : null, view?.inReview ? "waiting for review" : null, view?.owner].filter(Boolean).join(" · ")}</p>
          <h2 className="mt-1 text-3xl font-semibold text-drexel-navy">{title}</h2>
          {view?.inReview && view.reviewNote && <p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-sky-950">Note from the requester: {view.reviewNote}</p>}
          {!editable && <div className="mt-3"><Notice>You can look but not change this. {s.edit === "admins" ? "Only admins edit it." : s.edit === "publishers" ? "Communications and admins edit it." : "Ask its department or Communications."}</Notice></div>}
          {s.twoAdmins && <p className="mt-2 text-sm text-slate-600">Changes here need a second admin to publish.</p>}
        </header>
        <SearchPreview s={s} vals={vals} />
        <fieldset disabled={!editable || uploading} className="space-y-5">
          {s.fields.filter(visible).map((f) => <FieldInput key={f.name} f={f} value={vals[f.name]} onChange={(v) => set(f.name, v)} ctx={ctx} />)}
        </fieldset>
        {!!view?.problems.length && (
          <div className="rounded-2xl bg-amber-50 p-4 text-amber-950"><p className="font-semibold">Before this can go live:</p><ul className="mt-1 list-disc pl-5">{view.problems.map((p) => <li key={p}>{p}</li>)}</ul></div>
        )}
        {act.error && <Notice>{act.error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        <div className="sticky bottom-0 -mx-2 flex flex-wrap gap-3 border-t border-slate-200 bg-white px-2 py-4">
          {editable && <Button disabled={act.busy || uploading || (!dirty && !isNew)} onClick={save}>{isNew ? "Create draft" : "Save draft"}</Button>}
          {!isNew && view?.hasDraft && !dirty && (view.canPublish
            ? <Button disabled={act.busy || uploading || !!view.problems.length} onClick={publish}>Publish to website</Button>
            : editable && !view.inReview && <Button variant="quiet" disabled={act.busy || uploading} onClick={review}>Ask to publish</Button>)}
          {!isNew && view?.inReview && view.canPublish && view.reviewId && <Button variant="quiet" disabled={act.busy || uploading} onClick={sendBack}>Send back with a note</Button>}
          {!isNew && view?.hasDraft && editable && <Button variant="danger" disabled={act.busy || uploading} onClick={discard}>Discard draft</Button>}
          {view?.isLive && view.slug && <a className="inline-flex min-h-11 items-center gap-1.5 px-2 font-semibold text-drexel-blue underline" href={`/events/${view.slug}/`} target="_blank" rel="noopener">See it live <Icon name="out" className="size-4" /></a>}
        </div>
      </div>
    );
  };

  if (inline) return <Panel title={s.label}>{body()}</Panel>;
  return (
    <Sheet label={s.label} onClose={onClose} guard={() => !uploading && (!dirty || window.confirm("You have unsaved changes. Close anyway?"))}>
      <div className="mx-auto max-w-3xl p-6 sm:p-10">{body()}</div>
    </Sheet>
  );
}

// ---- One field, any kind -------------------------------------------------------------------------------------

function FieldInput({ f, value, onChange, ctx }: { f: FieldSpec; value: unknown; onChange: (v: unknown) => void; ctx: Ctx }) {
  const label = `${f.label}${f.required ? " *" : ""}`;
  const help = f.help && <span className="mt-1 block text-[0.85rem] text-slate-600">{f.help}</span>;
  const str = typeof value === "string" ? value : "";
  switch (f.kind) {
    case "string": case "email": case "url": case "month": case "date":
      return <Field label={label}><input className={inputCls} type={f.kind === "url" ? "url" : f.kind === "email" ? "email" : f.kind === "date" ? "date" : f.kind === "month" ? "month" : "text"} maxLength={f.max} value={str} onChange={(e) => onChange(e.target.value)} placeholder={f.kind === "url" ? "https://" : undefined} />{help}</Field>;
    case "text":
      return <Field label={`${label}${f.max ? ` (${str.length}/${f.max})` : ""}`}><textarea className={inputCls} rows={f.max && f.max > 600 ? 7 : 3} maxLength={f.max} value={str} onChange={(e) => onChange(e.target.value)} />{help}</Field>;
    case "datetime":
      return <Field label={`${label} (Eastern)`}><input type="datetime-local" className={inputCls} value={toLocal(str || null)} onChange={(e) => onChange(fromLocal(e.target.value))} />{help}</Field>;
    case "bool":
      return <label className="flex items-center gap-3 font-semibold text-drexel-navy"><input type="checkbox" className="size-5" checked={value === true} onChange={(e) => onChange(e.target.checked)} />{f.label}</label>;
    case "select":
      return <Field label={label}><select className={inputCls} value={str} onChange={(e) => onChange(e.target.value)}><option value="">Choose…</option>{opts(f.options).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>{help}</Field>;
    case "image":
      return <div><p className="text-sm font-semibold text-drexel-navy">{label}</p>{help}<div className="mt-2"><ImagePicker value={value as Img} onChange={onChange} disabled={ctx.disabled} projectId={ctx.projectId} dataset={ctx.dataset} /></div></div>;
    case "images":
      return <Gallery f={f} value={(value as GalleryItem[]) ?? []} onChange={onChange} ctx={ctx} />;
    case "file":
      return <PdfField f={f} value={value as { assetId: string } | null} onChange={onChange} ctx={ctx} />;
    case "richText":
      return <RichText label={label} help={f.help} value={str} onChange={onChange} />;
    case "link":
      return <Group title={label} help={f.help}><LinkRow value={value as Record<string, string> | null} onChange={onChange} />{value != null && <Button variant="quiet" onClick={() => onChange(null)}>Remove link</Button>}</Group>;
    case "links":
    case "list":
      return <ListField f={f} value={(value as Record<string, unknown>[]) ?? []} onChange={onChange} ctx={ctx} />;
    case "object": {
      const o = (value ?? {}) as Record<string, unknown>;
      return <Group title={label} help={f.help}>{(f.fields ?? []).map((sub) => <FieldInput key={sub.name} f={sub} value={o[sub.name]} onChange={(v) => onChange({ ...o, [sub.name]: v })} ctx={ctx} />)}</Group>;
    }
    case "ref":
    case "refs":
      return <RefField f={f} value={value} onChange={onChange} ctx={ctx} />;
    default:
      return null;
  }
}

function Group({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-3xl border border-slate-200 p-4 sm:p-5">
      <legend className="px-2 font-semibold text-drexel-navy">{title}</legend>
      {help && <p className="-mt-2 text-[0.85rem] text-slate-600">{help}</p>}
      {children}
    </fieldset>
  );
}

function LinkRow({ value, onChange }: { value: Record<string, string> | null; onChange: (v: unknown) => void }) {
  const v = value ?? { label: "", url: "" };
  const set = (k: string, x: string) => { const n = { ...v, [k]: x }; onChange(!n.label && !n.url ? null : n); };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Link text"><input className={inputCls} maxLength={100} value={v.label ?? ""} onChange={(e) => set("label", e.target.value)} /></Field>
      <Field label="Web address"><input className={inputCls} type="url" placeholder="https://" value={v.url ?? ""} onChange={(e) => set("url", e.target.value)} /></Field>
    </div>
  );
}

const move = <T,>(arr: T[], i: number, d: number) => { const a = [...arr]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; };
const itemKey = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function ListField({ f, value, onChange, ctx }: { f: FieldSpec; value: Record<string, unknown>[]; onChange: (v: unknown) => void; ctx: Ctx }) {
  const isLinks = f.kind === "links";
  const sub = f.fields ?? [];
  const blank = () => ({ _key: itemKey(), ...Object.fromEntries(sub.map((x) => [x.name, emptyValue(x)])) });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const titleOf = (it: Record<string, unknown>, i: number) => {
    const first = it[sub[0]?.name];
    if (typeof first === "string" && first) return sub[0].kind === "datetime" ? nice(first) : first;
    return `${f.label} #${i + 1}`;
  };
  return (
    <Group title={`${f.label}${value.length ? ` (${value.length})` : ""}`} help={f.help}>
      <ol className="space-y-2">
        {value.map((it, i) => {
          const k = String(it._key ?? i);
          const upd = (patch: Record<string, unknown>) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <li key={k} className="rounded-2xl bg-[#f2f5f9] p-3">
              {isLinks ? (
                <LinkRow value={it as Record<string, string>} onChange={(v) => upd((v as Record<string, unknown>) ?? { label: "", url: "" })} />
              ) : (
                <>
                  <button type="button" className="flex w-full items-center justify-between gap-3 text-left font-semibold text-drexel-navy" onClick={() => setOpenKey(openKey === k ? null : k)} aria-expanded={openKey === k}>
                    <span className="truncate">{titleOf(it, i)}{typeof it.status === "string" && it.status !== "scheduled" && it.status ? ` · ${it.status}` : ""}{String(it._key ?? "").startsWith("portal-") ? " · from portal roster" : ""}</span>
                    <span className="text-sm text-drexel-blue">{openKey === k ? "Close" : "Edit"}</span>
                  </button>
                  {openKey === k && <div className="mt-3 space-y-4">{sub.map((s) => <FieldInput key={s.name} f={s} value={it[s.name]} onChange={(v) => upd({ [s.name]: v })} ctx={ctx} />)}</div>}
                </>
              )}
              {!ctx.disabled && (
                <div className="mt-2 flex gap-2">
                  <Button variant="quiet" aria-label="Move up" onClick={() => onChange(move(value, i, -1))}>↑</Button>
                  <Button variant="quiet" aria-label="Move down" onClick={() => onChange(move(value, i, 1))}>↓</Button>
                  <Button variant="danger" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!ctx.disabled && (!f.maxItems || value.length < f.maxItems) && (
        <Button variant="quiet" onClick={() => { const b = blank(); onChange([...value, b]); setOpenKey(String(b._key)); }}>Add {isLinks ? "a link" : "an entry"}</Button>
      )}
    </Group>
  );
}

type GalleryItem = { _key?: string; assetId: string; alt: string; credit?: string };

/** Files from a drop, including everything inside dropped folders (one level of nesting is plenty for camera dumps). */
async function droppedFiles(dt: DataTransfer): Promise<File[]> {
  const entries = Array.from(dt.items ?? []).map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => Boolean(e));
  if (!entries.some((e) => e.isDirectory)) return Array.from(dt.files);
  const out: File[] = [];
  const walk = async (e: FileSystemEntry, depth: number): Promise<void> => {
    if (e.isFile) { out.push(await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no))); return; }
    if (!e.isDirectory || depth > 2) return;
    const reader = (e as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) break;
      for (const c of batch) await walk(c, depth + 1);
    }
  };
  for (const e of entries) await walk(e, 0);
  return out.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

function Gallery({ f, value, onChange, ctx }: { f: FieldSpec; value: GalleryItem[]; onChange: (v: unknown) => void; ctx: Ctx }) {
  const act = useAction();
  const [progress, setProgress] = useState("");
  const [credit, setCredit] = useState("");
  const [uploadReport, setUploadReport] = useState("");
  const [bulkAlt, setBulkAlt] = useState("");
  const add = (files: FileList | File[]) => {
    const available = Math.max(0,(f.maxItems ?? 200)-value.length);
    const selected = Array.from(files);
    const list = selected.slice(0,available);
    if(act.busy)return;
    setUploadReport("");
    ctx.uploadBusy?.(true);
    void act.run(async () => {
      const added: GalleryItem[] = [];
      const failed: string[] = [];
      let done = 0;
      try {
        // Three at a time: much faster for a big batch, still gentle on the server's rate limit.
        const queue = [...list];
        const one = async (file: File) => {
          try {
            if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size>30*1024*1024) throw new Error("Choose JPEG, PNG or WebP under 30 MB.");
            const blob = await shrinkPhoto(file);
            const res = await fetch("/api/portal/site/assets", { method: "POST", body: blob, headers: { "content-type": "image/jpeg" }, credentials: "same-origin" });
            const data = (await res.json().catch(() => null)) as { assetId?: string; error?: string } | null;
            if (!res.ok || !data?.assetId) throw new Error(data?.error ?? "Upload rejected.");
            if (![...value,...added].some(x=>x.assetId===data.assetId)) added.push({ _key: itemKey(), assetId: data.assetId, alt: "", credit: credit.trim() });
          } catch (e) { failed.push(file.name + ": " + (e instanceof Error?e.message:"Upload failed.")); }
          finally { done++; setProgress(`Uploaded ${done} of ${list.length}…`); }
        };
        setProgress(`Uploading ${list.length} photo${list.length === 1 ? "" : "s"}…`);
        await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => { for (let f = queue.shift(); f; f = queue.shift()) await one(f); }));
        if(added.length) onChange([...value, ...added]);
        setUploadReport(`${added.length} photos added. ${selected.length-list.length} skipped (gallery limit). ${failed.length} failed.`+(failed.length?" "+failed.join("; "):""));
      } finally { setProgress("");ctx.uploadBusy?.(false); }
    });
  };
  const missing = value.filter((p) => (p.alt ?? "").trim().length < 5).length;
  return (
    <Group title={`${f.label} (${value.length})`} help={f.help}>
      {missing > 0 && (
        <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <p>{missing} photo{missing > 1 ? "s need" : " needs"} a short description before saving.</p>
          {!ctx.disabled && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="min-w-64 flex-1 font-semibold">Describe them all at once<input className={inputCls} maxLength={160} placeholder="e.g. Graduate students at the Winter Social" value={bulkAlt} disabled={act.busy} onChange={(e) => setBulkAlt(e.target.value)} /></label>
              <Button variant="quiet" disabled={act.busy || bulkAlt.trim().length < 5} onClick={() => { let n = 0; onChange(value.map((x) => ((x.alt ?? "").trim().length < 5 ? { ...x, alt: `${bulkAlt.trim()} (${++n})`.slice(0, 180) } : x))); }}>Fill the {missing} empty</Button>
            </div>
          )}
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {value.map((p, i) => {
          const src = cdn(ctx.projectId, ctx.dataset, p.assetId, 400);
          return (
            <li key={p._key ?? p.assetId} className="rounded-2xl bg-[#f2f5f9] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {src && <img src={src} alt={p.alt} className="aspect-[4/3] w-full rounded-xl object-cover" loading="lazy" />}
              <input aria-label={`Description of photo ${i + 1}`} className={`${inputCls} text-sm`} maxLength={180} placeholder="Describe the photo" value={p.alt ?? ""} disabled={ctx.disabled||act.busy} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} />
              {!ctx.disabled && (
                <div className="mt-1 flex gap-1">
                  <Button disabled={act.busy} variant="quiet" className="min-h-9 px-3" aria-label="Move earlier" onClick={() => onChange(move(value, i, -1))}>←</Button>
                  <Button disabled={act.busy} variant="quiet" className="min-h-9 px-3" aria-label="Move later" onClick={() => onChange(move(value, i, 1))}>→</Button>
                  <Button disabled={act.busy} variant="danger" className="min-h-9 px-3" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!ctx.disabled && <div className="space-y-2">
        <label className="block text-sm font-semibold">Photo credit applied to new photos (optional)<input className={inputCls} value={credit} maxLength={100} disabled={act.busy} onChange={e=>setCredit(e.target.value)}/></label>
        <div className="rounded-xl border-2 border-dashed border-slate-300 p-4" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(act.busy)return;const dt=e.dataTransfer;void droppedFiles(dt).then(fs=>{if(fs.length)add(fs);});}}>
          <p className="mb-2 text-sm">Drop photos or a whole folder here (up to {f.maxItems ?? 200} per event), or select files. Then describe them all at once, or one by one.</p>
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[#e6eef7] px-5 font-semibold text-drexel-navy hover:bg-[#d3e1f0]">
          {act.busy ? progress || "Uploading…" : "Add photos"}
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={act.busy} onChange={(e) => { if (e.target.files?.length) add(e.target.files); e.target.value = ""; }} />
        </label></div></div>}
      <p role="status" aria-live="polite" className="text-sm text-slate-700">{progress || uploadReport}</p>
      <p className="text-sm text-slate-600">Photos are re-saved without location data. Only post photos everyone in them is OK being public.</p>
      {act.error && <Notice>{act.error}</Notice>}
    </Group>
  );
}

function PdfField({ f, value, onChange, ctx }: { f: FieldSpec; value: { assetId: string } | null; onChange: (v: unknown) => void; ctx: Ctx }) {
  const act = useAction();
  const m = value && /^file-([A-Za-z0-9]+)-pdf$/.exec(value.assetId);
  const href = m ? `https://cdn.sanity.io/files/${ctx.projectId}/${ctx.dataset}/${m[1]}.pdf` : null;
  return (
    <Group title={f.label} help={f.help}>
      {href ? <a className="font-semibold text-drexel-blue underline" href={href} target="_blank" rel="noopener">Open the current PDF</a> : <p className="text-slate-600">No PDF yet.</p>}
      {!ctx.disabled && (
        <div className="flex flex-wrap gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[#e6eef7] px-5 font-semibold text-drexel-navy">
            {act.busy ? "Uploading…" : value ? "Replace PDF" : "Upload PDF"}
            <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => {
              const file = e.target.files?.[0]; e.target.value = "";
              if (file) act.run(async () => {
                const res = await fetch("/api/portal/site/assets", { method: "POST", body: file, headers: { "content-type": "application/pdf" }, credentials: "same-origin" });
                const data = (await res.json().catch(() => null)) as { assetId?: string; error?: string } | null;
                if (!res.ok || !data?.assetId) throw new Error(data?.error ?? "The PDF couldn't be uploaded.");
                onChange({ assetId: data.assetId });
              });
            }} />
          </label>
          {value && <Button variant="danger" onClick={() => onChange(null)}>Remove</Button>}
        </div>
      )}
      {act.error && <Notice>{act.error}</Notice>}
    </Group>
  );
}

function RichText({ label, help, value, onChange }: { label: string; help?: string; value: string; onChange: (v: string) => void }) {
  const [preview, setPreview] = useState(false);
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-drexel-navy">{label}</span>
        <button type="button" className="text-sm font-semibold text-drexel-blue underline" onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button>
      </div>
      {preview ? (
        <div className="mt-1.5 min-h-40 space-y-3 rounded-xl border border-slate-300 bg-white p-4">
          {value.split(/\n{2,}/).map((p, i) => p.startsWith("## ") ? <h3 key={i} className="text-2xl font-semibold text-drexel-navy">{p.slice(3)}</h3> : p.startsWith("### ") ? <h4 key={i} className="text-xl font-semibold text-drexel-navy">{p.slice(4)}</h4> : <p key={i} className="whitespace-pre-line">{p.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")}</p>)}
        </div>
      ) : (
        <textarea aria-label={label} className={`${inputCls} font-mono text-[0.95rem]`} rows={12} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
      <span className="mt-1 block text-[0.85rem] text-slate-600">
        {help ? `${help} ` : ""}Blank line = new paragraph. <code>## </code> heading, <code>- </code> bullet, <code>**bold**</code>, <code>*italic*</code>, <code>[text](https://…)</code> link.
      </span>
    </div>
  );
}

function RefField({ f, value, onChange, ctx }: { f: FieldSpec; value: unknown; onChange: (v: unknown) => void; ctx: Ctx }) {
  const o = useLoad(() => api<{ options: { id: string; title: string; when?: string }[] }>(`/site/options?section=${ctx.section.id}&field=${f.name}`), f.name);
  const [find, setFind] = useState("");
  if (o.error) return <Field label={f.label}><Notice>{o.error}</Notice></Field>;
  const list = o.data?.options ?? [];
  if (f.kind === "ref") {
    return (
      <Field label={f.label}>
        <select className={inputCls} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
          <option value="">None</option>
          {list.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
        {f.help && <span className="mt-1 block text-[0.85rem] text-slate-600">{f.help}</span>}
      </Field>
    );
  }
  const chosen = new Set((value as string[]) ?? []);
  return (
    <Group title={`${f.label} (${chosen.size})`} help={f.help}>
      <input aria-label={`Search ${f.label}`} className={`${inputCls} mt-0!`} placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} />
      <ul className="max-h-60 space-y-1 overflow-y-auto">
        {list.filter((x) => chosen.has(x.id) || (find && x.title.toLowerCase().includes(find.toLowerCase()))).slice(0, 40).map((x) => (
          <li key={x.id}>
            <label className="flex items-center gap-3">
              <input type="checkbox" className="size-5" checked={chosen.has(x.id)} onChange={(e) => { const n = new Set(chosen); if (e.target.checked) n.add(x.id); else n.delete(x.id); onChange([...n]); }} />
              {x.title}{x.when ? <span className="text-sm text-slate-600"> · {x.when.slice(0, 10)}</span> : null}
            </label>
          </li>
        ))}
      </ul>
    </Group>
  );
}

