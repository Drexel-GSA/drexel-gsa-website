"use client";

import { useState } from "react";
import { api, type Me, shrinkPhoto } from "./api";
import { Icon } from "./icons";
import { Button, Chip, Field, inputCls, Notice, Panel, Sheet, td, th, useAction, useLoad } from "./ui";

// ---- Eastern time <-> the browser's date-time inputs ---------------------------------------------------

const TZ = "America/New_York";
const parts = (d: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
/** ISO instant -> "2027-01-10T10:00" as seen in Philadelphia. */
export function toLocal(iso: string | null | undefined) {
  if (!iso) return "";
  const p = parts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/** "2027-01-10T10:00" in Philadelphia -> ISO instant (handles daylight saving). */
export function fromLocal(local: string) {
  if (!local) return null;
  const guess = new Date(`${local}:00Z`);
  const p = parts(guess);
  const asSeen = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess.getTime() - (asSeen - guess.getTime())).toISOString();
}
const nice = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "No date";

const cdn = (projectId: string, dataset: string, assetId: string, w = 600) => {
  const m = /^image-([A-Za-z0-9]+)-(\d+x\d+)-(\w+)$/.exec(assetId);
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=${w}&fit=max&auto=format` : null;
};

async function uploadImage(file: File): Promise<string> {
  const blob = await shrinkPhoto(file); // re-saving drops camera and GPS data
  const res = await fetch("/api/portal/site/assets", { method: "POST", body: blob, headers: { "content-type": "image/jpeg" }, credentials: "same-origin" });
  const data = (await res.json().catch(() => null)) as { assetId?: string; error?: string } | null;
  if (!res.ok || !data?.assetId) throw new Error(data?.error ?? "The photo couldn't be uploaded.");
  return data.assetId;
}

// ---- Types from the API --------------------------------------------------------------------------------

type Status = "scheduled" | "rescheduled" | "postponed" | "canceled";
type DateRow = { _key?: string; startsAt: string | null; endsAt: string | null; status: Status; previousStartsAt: string | null; dateTentative: boolean; venue: string; note: string; registrationUrl: string; soldOut: boolean };
type Img = { assetId: string; alt: string; credit: string } | null;
type EventDoc = {
  title: string; slug: string; summary: string; category: string; department: string; status: Status; previousStartsAt: string | null; dateTentative: boolean;
  startsAt: string | null; endsAt: string | null; modality: string; venue: string; onlineDetails: string; accessibility: string; eligibility: string; cost: string;
  registrationUrl: string; soldOut: boolean; registrationOpensAt: string | null; registrationClosesAt: string | null; image: Img; dates: DateRow[];
};
type EventView = { id: string; rev: string | null; hasDraft: boolean; isLive: boolean; owner: string | null; canEdit: boolean; canPublish: boolean; problems: string[]; doc: EventDoc };
type ListRow = { id: string; title: string; when: string | null; status: string; dates: number; live: boolean; draft: boolean; owner: string | null; canEdit: boolean; inReview: boolean };
type Review = { id: number; doc_id: string; title: string; note: string | null; requested_at: string; requested_by: string | null };

const STATUSES: { value: Status; label: string }[] = [
  { value: "scheduled", label: "Scheduled" },
  { value: "rescheduled", label: "Rescheduled" },
  { value: "postponed", label: "Postponed" },
  { value: "canceled", label: "Canceled" },
];

// ---- Section ---------------------------------------------------------------------------------------------

export function Website({ me }: { me: Me }) {
  const [tab, setTab] = useState<"events" | "team">("events");
  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-lg text-slate-700">
        Change the public website from here. Your edits are saved as a draft; Communications or an admin publishes them, and the site updates in a few minutes.
      </p>
      <div role="tablist" aria-label="Website" className="flex gap-2">
        {(["events", "team"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => setTab(t)} className={`min-h-11 rounded-full px-5 font-semibold ${tab === t ? "bg-drexel-navy text-white" : "bg-[#e6eef7] text-drexel-navy"}`}>
            {t === "events" ? "Events" : "About page"}
          </button>
        ))}
      </div>
      {tab === "events" ? <Events /> : <Team me={me} />}
    </div>
  );
}

function Events() {
  const { data, error, reload } = useLoad(() => api<{ events: ListRow[]; canPublish: boolean }>("/site/events"));
  const reviews = useLoad(() => api<{ reviews: Review[] }>("/site/reviews"));
  const [open, setOpen] = useState<string | "new" | null>(null);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "mine" | "drafts">("all");
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p role="status">Loading events…</p>;
  const list = data.events.filter((e) => (!q || e.title.toLowerCase().includes(q.toLowerCase())) && (only === "all" || (only === "mine" ? e.canEdit : e.draft)));
  const refresh = () => {
    reload();
    reviews.reload();
  };
  return (
    <div className="space-y-6">
      {data.canPublish && !!reviews.data?.reviews.length && (
        <Panel title="Waiting for you to publish">
          <ul className="space-y-2">
            {reviews.data.reviews.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4">
                <span><strong>{r.title}</strong> <span className="text-sm text-slate-600">from {r.requested_by ?? "a board member"}{r.note ? `: "${r.note}"` : ""}</span></span>
                <Button onClick={() => setOpen(r.doc_id)}>Review</Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title="Events" actions={<Button onClick={() => setOpen("new")}><Icon name="plus" className="mr-1.5 size-4" />New event</Button>}>
        <div className="mb-4 flex flex-wrap gap-3">
          <input aria-label="Search events" className={`${inputCls} mt-0! max-w-xs`} placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Show" className={`${inputCls} mt-0! max-w-48`} value={only} onChange={(e) => setOnly(e.target.value as typeof only)}>
            <option value="all">All events</option>
            <option value="mine">Ones I can edit</option>
            <option value="drafts">Unpublished changes</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem]">
            <thead><tr><th className={th}>Event</th><th className={th}>When</th><th className={th}>State</th><th className={th}>Department</th></tr></thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td className={td}>
                    <button type="button" className="text-left font-semibold text-drexel-blue hover:underline" onClick={() => setOpen(e.id)}>{e.title}</button>
                    {e.dates > 1 && <span className="ml-2 text-sm text-slate-600">{e.dates} dates</span>}
                  </td>
                  <td className={td}>{nice(e.when)}</td>
                  <td className={`${td} space-x-1`}>
                    {e.status !== "scheduled" && <Chip value="overdue" label={e.status} />}
                    {e.live ? <Chip value="approved" label="Live" /> : <Chip value="declined" label="Not live" />}
                    {e.draft && <Chip value="new" label={e.inReview ? "In review" : "Draft"} />}
                  </td>
                  <td className={td}>{e.owner ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <p className="py-6 text-slate-600">No events match.</p>}
        </div>
      </Panel>
      {open && <EventEditor id={open} onClose={() => { setOpen(null); refresh(); }} onCreated={(id) => setOpen(id)} />}
    </div>
  );
}

const blank: EventDoc = {
  title: "", slug: "", summary: "", category: "Community", department: "", status: "scheduled", previousStartsAt: null, dateTentative: false, startsAt: null, endsAt: null,
  modality: "In person", venue: "", onlineDetails: "", accessibility: "", eligibility: "", cost: "Free", registrationUrl: "", soldOut: false,
  registrationOpensAt: null, registrationClosesAt: null, image: null, dates: [],
};

function EventEditor({ id, onClose, onCreated }: { id: string; onClose: () => void; onCreated: (id: string) => void }) {
  const isNew = id === "new";
  const loaded = useLoad(() => (isNew ? Promise.resolve(null) : api<{ event: EventView; projectId: string; dataset: string }>(`/site/events/${id}`)), id);
  const [doc, setDoc] = useState<EventDoc | null>(null);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction();
  const view = loaded.data?.event ?? null;
  const current = doc ?? view?.doc ?? (isNew ? blank : null);
  const set = (patch: Partial<EventDoc>) => {
    setDoc({ ...current!, ...patch });
    setDirty(true);
    setMsg(null);
  };
  const editable = isNew || !!view?.canEdit;

  if (loaded.error) return <Sheet label="Event" onClose={onClose}><div className="p-8"><Notice>{loaded.error}</Notice></div></Sheet>;
  if (!current) return <Sheet label="Event" onClose={onClose}><p role="status" className="p-8">Loading…</p></Sheet>;

  const payload = () => ({
    ...current,
    image: current.image ? { assetId: current.image.assetId, alt: current.image.alt, credit: current.image.credit } : null,
    dates: current.dates.map((d) => ({ ...d })),
  });
  const save = () =>
    act.run(async () => {
      if (isNew) {
        const r = await api<{ id: string }>("/site/events", { method: "POST", body: payload() });
        setDirty(false);
        onCreated(r.id);
        return;
      }
      const r = await api<{ event: EventView }>(`/site/events/${id}`, { method: "PUT", body: { rev: view?.rev ?? null, fields: payload() } });
      setDoc(null);
      setDirty(false);
      loaded.reload();
      setMsg(r.event.problems.length ? "Draft saved. Fix the items below before it can go live." : "Draft saved.");
    });
  const review = () => act.run(() => api(`/site/events/${id}/review`, { method: "POST", body: {} }), () => setMsg("Sent to Communications for review."));
  const publish = () => act.run(() => api(`/site/events/${id}/publish`, { method: "POST", body: { rev: view?.rev } }), () => { setMsg("Published. The website updates in a few minutes."); loaded.reload(); });
  const discard = () => window.confirm("Throw away the unpublished changes? The live version stays.") && act.run(() => api(`/site/events/${id}`, { method: "DELETE" }), () => { setDoc(null); loaded.reload(); setMsg("Draft discarded."); });

  const dt = (label: string, value: string | null, on: (v: string | null) => void) => (
    <Field label={`${label} (Eastern)`}><input type="datetime-local" className={inputCls} disabled={!editable} value={toLocal(value)} onChange={(e) => on(fromLocal(e.target.value))} /></Field>
  );
  const repeating = current.dates.length > 0;

  return (
    <Sheet label={current.title || "New event"} onClose={onClose} guard={() => !dirty || window.confirm("You have unsaved changes. Close anyway?")}>
      <div className="mx-auto max-w-3xl space-y-6 p-6 sm:p-10">
        <header>
          <p className="text-sm font-semibold text-slate-600">{isNew ? "New event" : [view?.isLive ? "Live on the website" : "Not on the website yet", view?.hasDraft ? "has unpublished changes" : null, view?.owner ? `${view.owner}` : null].filter(Boolean).join(" · ")}</p>
          <h2 className="mt-1 text-3xl font-semibold text-drexel-navy">{current.title || "New event"}</h2>
          {!editable && <Notice>Only {view?.owner ?? "Communications"} and Communications can change this event.</Notice>}
        </header>

        <fieldset disabled={!editable} className="space-y-4">
          <Field label="Event name"><input className={inputCls} maxLength={120} value={current.title} onChange={(e) => set({ title: e.target.value })} /></Field>
          <Field label="Summary (one or two sentences)"><textarea className={inputCls} rows={3} maxLength={500} value={current.summary} onChange={(e) => set({ summary: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Category"><select className={inputCls} value={current.category} onChange={(e) => set({ category: e.target.value })}>{["Academic", "Advocacy", "Community", "Trip", "Wellness", "Other"].map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Format"><select className={inputCls} value={current.modality} onChange={(e) => set({ modality: e.target.value })}>{["In person", "Virtual", "Hybrid"].map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Price"><input className={inputCls} value={current.cost} onChange={(e) => set({ cost: e.target.value })} placeholder="Free" /></Field>
          </div>
          <Field label="Organized by (shown as Hosted by)"><input className={inputCls} value={current.department} onChange={(e) => set({ department: e.target.value })} /></Field>
          <Field label="Location"><input className={inputCls} value={current.venue} onChange={(e) => set({ venue: e.target.value })} placeholder="Graduate Student Lounge, Main Building 010A" /></Field>
        </fieldset>

        <Panel title="Date and status">
          <fieldset disabled={!editable} className="space-y-4">
            <label className="flex items-center gap-3"><input type="checkbox" className="size-5" checked={repeating} onChange={(e) => set({ dates: e.target.checked ? [{ startsAt: current.startsAt, endsAt: current.endsAt, status: "scheduled", previousStartsAt: null, dateTentative: false, venue: "", note: "", registrationUrl: "", soldOut: false }] : [] })} /> This event repeats (several dates)</label>
            {!repeating ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">{dt("Starts", current.startsAt, (v) => set({ startsAt: v }))}{dt("Ends", current.endsAt, (v) => set({ endsAt: v }))}</div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Status"><select className={inputCls} value={current.status} onChange={(e) => set({ status: e.target.value as Status })}>{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></Field>
                  {(current.status === "rescheduled" || current.status === "postponed") && dt("Originally planned for", current.previousStartsAt, (v) => set({ previousStartsAt: v }))}
                </div>
                <label className="flex items-center gap-3"><input type="checkbox" className="size-5" checked={current.dateTentative} onChange={(e) => set({ dateTentative: e.target.checked })} /> Date is tentative</label>
              </>
            ) : (
              <ol className="space-y-3">
                {current.dates.map((d, i) => {
                  const upd = (p: Partial<DateRow>) => set({ dates: current.dates.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                  return (
                    <li key={d._key ?? i} className="rounded-2xl bg-white p-4">
                      <div className="flex items-center justify-between"><strong>Date {i + 1}</strong><Button variant="danger" onClick={() => set({ dates: current.dates.filter((_, j) => j !== i) })}>Remove</Button></div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {dt("Starts", d.startsAt, (v) => upd({ startsAt: v }))}
                        {dt("Ends", d.endsAt, (v) => upd({ endsAt: v }))}
                        <Field label="Status"><select className={inputCls} value={d.status} onChange={(e) => upd({ status: e.target.value as Status })}>{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></Field>
                        <Field label="Note for this date"><input className={inputCls} maxLength={120} value={d.note} onChange={(e) => upd({ note: e.target.value })} /></Field>
                      </div>
                      <label className="mt-3 flex items-center gap-3"><input type="checkbox" className="size-5" checked={d.dateTentative} onChange={(e) => upd({ dateTentative: e.target.checked })} /> Tentative</label>
                    </li>
                  );
                })}
                <Button variant="quiet" onClick={() => set({ dates: [...current.dates, { startsAt: null, endsAt: null, status: "scheduled", previousStartsAt: null, dateTentative: false, venue: "", note: "", registrationUrl: "", soldOut: false }] })}>Add a date</Button>
              </ol>
            )}
          </fieldset>
        </Panel>

        <Panel title="Registration">
          <fieldset disabled={!editable} className="space-y-4">
            <Field label="Registration link (DragonLink, https://)"><input className={inputCls} value={current.registrationUrl} onChange={(e) => set({ registrationUrl: e.target.value })} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">{dt("Opens", current.registrationOpensAt, (v) => set({ registrationOpensAt: v }))}{dt("Closes", current.registrationClosesAt, (v) => set({ registrationClosesAt: v }))}</div>
            <label className="flex items-center gap-3"><input type="checkbox" className="size-5" checked={current.soldOut} onChange={(e) => set({ soldOut: e.target.checked })} /> Sold out / full</label>
          </fieldset>
        </Panel>

        <Panel title="Main image">
          <ImagePicker value={current.image} disabled={!editable} projectId={loaded.data?.projectId} dataset={loaded.data?.dataset} onChange={(image) => set({ image })} />
        </Panel>

        {!!view?.problems.length && (
          <div className="rounded-2xl bg-amber-50 p-4 text-amber-950">
            <p className="font-semibold">Before this can go live:</p>
            <ul className="mt-1 list-disc pl-5">{view.problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
        {act.error && <Notice>{act.error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}

        <div className="sticky bottom-0 -mx-6 flex flex-wrap gap-3 border-t border-slate-200 bg-white px-6 py-4 sm:-mx-10 sm:px-10">
          {editable && <Button disabled={act.busy || (!dirty && !isNew)} onClick={save}>{isNew ? "Create draft" : "Save draft"}</Button>}
          {!isNew && view?.hasDraft && !dirty && (view.canPublish ? <Button disabled={act.busy || !!view.problems.length} onClick={publish}>Publish to website</Button> : editable && <Button variant="quiet" disabled={act.busy} onClick={review}>Ask Communications to publish</Button>)}
          {!isNew && view?.hasDraft && editable && <Button variant="danger" disabled={act.busy} onClick={discard}>Discard draft</Button>}
          {view?.isLive && current.slug && <a className="inline-flex min-h-11 items-center gap-1.5 px-2 font-semibold text-drexel-blue underline" href={`/events/${current.slug}/`} target="_blank" rel="noopener">See it live <Icon name="out" className="size-4" /></a>}
        </div>
      </div>
    </Sheet>
  );
}

function ImagePicker({ value, onChange, disabled, projectId, dataset }: { value: Img; onChange: (v: Img) => void; disabled?: boolean; projectId?: string; dataset?: string }) {
  const act = useAction();
  const src = value && projectId ? cdn(projectId, dataset ?? "production", value.assetId) : null;
  return (
    <div className="space-y-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt={value?.alt ?? ""} className="max-h-56 rounded-2xl" />}
      {value && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Describe the picture (for screen readers)"><input className={inputCls} disabled={disabled} maxLength={180} value={value.alt} onChange={(e) => onChange({ ...value, alt: e.target.value })} /></Field>
          <Field label="Photo credit (optional)"><input className={inputCls} disabled={disabled} maxLength={150} value={value.credit} onChange={(e) => onChange({ ...value, credit: e.target.value })} /></Field>
        </div>
      )}
      {!disabled && (
        <div className="flex flex-wrap gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[#e6eef7] px-5 font-semibold text-drexel-navy hover:bg-[#d3e1f0]">
            {act.busy ? "Uploading…" : value ? "Replace photo" : "Upload photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) act.run(async () => onChange({ assetId: await uploadImage(f), alt: value?.alt ?? "", credit: value?.credit ?? "" }));
            }} />
          </label>
          {value && <Button variant="danger" onClick={() => onChange(null)}>Remove</Button>}
        </div>
      )}
      <p className="text-sm text-slate-600">Only post photos everyone in them is OK being public. Location data is removed automatically.</p>
      {act.error && <Notice>{act.error}</Notice>}
    </div>
  );
}

// ---- About page --------------------------------------------------------------------------------------------

type Profile = { member_id: number; name: string; title: string | null; department: string | null; show: number; position: string | null; site_department: string | null; bio: string | null; headshot_asset: string | null; headshot_alt: string | null; sort: number };
type TeamData = { profiles: Profile[]; term: { id: string; academicYear: string | null; hasDraft: boolean; rev: string | null } | null; projectId: string; dataset: string };

function Team({ me }: { me: Me }) {
  const { data, error, reload } = useLoad(() => api<TeamData>("/site/team"));
  const [editing, setEditing] = useState<Profile | null>(null);
  const [diff, setDiff] = useState<{ added: string[]; removed: string[]; updated: string[] } | null>(null);
  const act = useAction();
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p role="status">Loading…</p>;
  const admin = me.role === "admin";
  const sync = (preview: boolean) =>
    act.run(async () => {
      const r = await api<{ added: string[]; removed: string[]; updated: string[] }>("/site/team/sync", { method: "POST", body: { preview } });
      setDiff(r);
      if (!preview) reload();
    });
  return (
    <div className="space-y-6">
      {admin && (
        <Panel title={`Board on the About page${data.term?.academicYear ? ` (${data.term.academicYear})` : ""}`} actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="quiet" disabled={act.busy} onClick={() => sync(true)}>Preview changes</Button>
            <Button disabled={act.busy} onClick={() => sync(false)}>Copy to website draft</Button>
            {data.term?.hasDraft && <Button disabled={act.busy} onClick={() => act.run(() => api("/site/team/publish", { method: "POST", body: { rev: data.term?.rev } }), reload)}>Publish About page</Button>}
          </div>
        }>
          <p className="mb-4 text-slate-700">Turn on <strong>Show</strong> and add a position for each person who should appear. People added directly in Studio stay as they are.</p>
          {diff && (
            <Notice kind="ok">
              {[diff.added.length && `Adds ${diff.added.join(", ")}.`, diff.updated.length && `Updates ${diff.updated.join(", ")}.`, diff.removed.length && `Removes ${diff.removed.join(", ")}.`].filter(Boolean).join(" ") || "Nothing to change."}
            </Notice>
          )}
          {act.error && <Notice>{act.error}</Notice>}
        </Panel>
      )}
      <Panel title={admin ? "Profiles" : "My About-page profile"}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem]">
            <thead><tr><th className={th}>Name</th><th className={th}>Position on the site</th><th className={th}>Group</th><th className={th}>Shown</th><th className={th} /></tr></thead>
            <tbody>
              {data.profiles.map((p) => (
                <tr key={p.member_id}>
                  <td className={td}>{p.name}</td>
                  <td className={td}>{p.position ?? <span className="text-slate-500">—</span>}</td>
                  <td className={td}>{p.site_department ?? "—"}</td>
                  <td className={td}>{p.show ? <Chip value="approved" label="Yes" /> : <Chip value="declined" label="No" />}</td>
                  <td className={td}><Button variant="quiet" onClick={() => setEditing(p)}>Edit</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {editing && <ProfileSheet p={editing} admin={admin} projectId={data.projectId} dataset={data.dataset} onClose={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

function ProfileSheet({ p, admin, projectId, dataset, onClose }: { p: Profile; admin: boolean; projectId: string; dataset: string; onClose: () => void }) {
  const [form, setForm] = useState({ show: !!p.show, position: p.position ?? p.title ?? "", site_department: p.site_department ?? p.department ?? "", sort: p.sort, bio: p.bio ?? "" });
  const [photo, setPhoto] = useState<Img>(p.headshot_asset ? { assetId: p.headshot_asset, alt: p.headshot_alt ?? p.name, credit: "" } : null);
  const act = useAction();
  const save = () =>
    act.run(
      () => api(`/site/team/${p.member_id}`, { method: "PUT", body: { bio: form.bio, headshot: photo ? { assetId: photo.assetId, alt: photo.alt } : null, ...(admin ? { show: form.show, position: form.position, site_department: form.site_department, sort: form.sort } : {}) } }),
      onClose,
    );
  return (
    <Sheet label={p.name} onClose={onClose}>
      <div className="mx-auto max-w-2xl space-y-5 p-6 sm:p-10">
        <h2 className="text-3xl font-semibold text-drexel-navy">{p.name}</h2>
        <p className="text-slate-700">Only what&apos;s on this form appears on the public About page. Email, phone and everything else stays private.</p>
        {admin && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-3 sm:col-span-2"><input type="checkbox" className="size-5" checked={form.show} onChange={(e) => setForm({ ...form, show: e.target.checked })} /> Show on the website</label>
            <Field label="Position"><input className={inputCls} maxLength={100} value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} /></Field>
            <Field label="Group on the About page"><input className={inputCls} maxLength={60} value={form.site_department} onChange={(e) => setForm({ ...form, site_department: e.target.value })} /></Field>
            <Field label="Order (lower shows first)"><input type="number" min={0} max={999} className={inputCls} value={form.sort} onChange={(e) => setForm({ ...form, sort: Number(e.target.value) })} /></Field>
          </div>
        )}
        <Field label={`Bio (${form.bio.length}/1500)`}><textarea className={inputCls} rows={7} maxLength={1500} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></Field>
        <div>
          <p className="text-sm font-semibold text-drexel-navy">Photo</p>
          <ImagePicker value={photo} onChange={setPhoto} projectId={projectId} dataset={dataset} />
        </div>
        {act.error && <Notice>{act.error}</Notice>}
        <Button disabled={act.busy} onClick={save}>Save</Button>
      </div>
    </Sheet>
  );
}
