"use client";

import { useState } from "react";
import { api, type Me, shrinkPhoto } from "./api";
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
export const nice = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "No date";

export const cdn = (projectId: string, dataset: string, assetId: string, w = 600) => {
  const m = /^image-([A-Za-z0-9]+)-(\d+x\d+)-(\w+)$/.exec(assetId);
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=${w}&fit=max&auto=format` : null;
};

export async function uploadImage(file: File): Promise<string> {
  const blob = await shrinkPhoto(file); // re-saving drops camera and GPS data
  const res = await fetch("/api/portal/site/assets", { method: "POST", body: blob, headers: { "content-type": "image/jpeg" }, credentials: "same-origin" });
  const data = (await res.json().catch(() => null)) as { assetId?: string; error?: string } | null;
  if (!res.ok || !data?.assetId) throw new Error(data?.error ?? "The photo couldn't be uploaded.");
  return data.assetId;
}

export type Img = { assetId: string; alt: string; credit: string } | null;

export function ImagePicker({ value, onChange, disabled, projectId, dataset }: { value: Img; onChange: (v: Img) => void; disabled?: boolean; projectId?: string; dataset?: string }) {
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

export function Team({ me }: { me: Me }) {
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
