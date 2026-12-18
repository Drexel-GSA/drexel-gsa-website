"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, easternToday, photoUrl, shrinkPhoto, upload, type Member } from "./api";
import { Portrait } from "./people";
import type { Loaded } from "./person";
import { BIO_MAX, COOP, LABELS, LEVELS, PROFILE_FIELDS, SHIRTS, TERMS, type ProfileField } from "./profile-fields";
import { Button, Field, inputCls, Notice } from "./ui";

/** One form for adding someone, editing them, or editing yourself. Official details are locked for everyone but admins. */
export function ProfileForm({ person, loaded, admin, departments, onDirty, onSaved, onCancel }: {
  person: Member | null;
  loaded?: Loaded;
  admin: boolean;
  departments: string[];
  onDirty: () => void;
  onSaved: (id: number) => void;
  onCancel: () => void;
}) {
  const p = loaded?.profile;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<number | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | "remove" | null>(null);
  const [resume, setResume] = useState<File | "remove" | null>(null);
  const [fun, setFun] = useState<{ blob: Blob; url: string } | "remove" | null>(null);
  const [name, setName] = useState(person?.name ?? "");
  const [department, setDepartment] = useState(person?.department ?? "");
  const alertRef = useRef<HTMLDivElement>(null);
  const previewUrl = photo && photo !== "remove" ? photo.url : null;
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const funPreview = fun && fun !== "remove" ? fun.url : null;
  useEffect(() => () => { if (funPreview) URL.revokeObjectURL(funPreview); }, [funPreview]);
  useEffect(() => { if (error) alertRef.current?.scrollIntoView({ block: "center" }); }, [error]);

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const blob = await shrinkPhoto(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
      onDirty();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const save = async (form: HTMLFormElement) => {
    const f = new FormData(form);
    const val = (k: string) => String(f.get(k) ?? "").trim() || null;
    const body: Partial<Record<ProfileField, string | null>> = {};
    for (const k of PROFILE_FIELDS) if (k !== "graduation" && f.has(k)) body[k] = val(k);
    if (f.has("term")) {
      if (Boolean(val("term")) !== Boolean(val("year"))) return setError("Choose both a term and a year for the expected graduation.");
      body.graduation = val("term") ? `${val("term")} ${val("year")}` : null;
    }
    const official = { name: val("name") ?? [val("first_name"), val("last_name")].filter(Boolean).join(" "), department: val("department"), title: val("title") };
    setBusy(true);
    setError(null);
    try {
      let id = person?.id ?? created;
      if (id === null) {
        const r = await api<{ member: Member }>("/members", { method: "POST", body: { ...official, email: val("email") } });
        id = r.member.id;
        setCreated(id); // if a later step fails, saving again continues with the same person
      } else if (admin) {
        await api(`/members/${id}`, { method: "PATCH", body: official });
      }
      await api(`/members/${id}/profile`, { method: "PATCH", body });
      if (photo === "remove") await api(`/members/${id}/files/photo`, { method: "DELETE" });
      else if (photo) await upload(id, "photo", photo.blob);
      if (resume === "remove") await api(`/members/${id}/files/resume`, { method: "DELETE" });
      else if (resume) await upload(id, "resume", resume, resume.name);
      if (fun === "remove") await api(`/members/${id}/files/fun`, { method: "DELETE" });
      else if (fun) await upload(id, "fun", fun.blob);
      onSaved(id);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const text = (k: ProfileField, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={LABELS[k]}><input name={k} defaultValue={p?.[k] ?? ""} maxLength={100} className={inputCls} {...extra} /></Field>
  );
  const choice = (k: ProfileField, options: readonly string[]) => (
    <Field label={LABELS[k]}>
      <select name={k} defaultValue={p?.[k] ?? ""} className={inputCls}><option value="">Not set</option>{options.map((o) => <option key={o}>{o}</option>)}</select>
    </Field>
  );
  const [term, year] = p?.graduation?.split(" ") ?? ["", ""];
  const now = Number(easternToday().slice(0, 4));
  const years = [...new Set([...(year ? [Number(year)] : []), ...Array.from({ length: 8 }, (_, i) => now + i)])].sort();
  const hasPhoto = photo === "remove" ? false : Boolean(photo ?? person?.photo);
  const hasResume = resume === "remove" ? null : (resume?.name ?? loaded?.resume?.name ?? (loaded?.resume ? "Resume on file" : null));
  const fileBtn = "inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[#e6eef7] px-5 text-[0.95rem] font-semibold text-drexel-navy hover:bg-[#d3e1f0] has-focus-visible:outline-3 has-focus-visible:outline-drexel-blue";

  return (
    <form
      className="p-5 sm:p-8"
      onChange={onDirty}
      onSubmit={(e) => {
        e.preventDefault();
        void save(e.currentTarget);
      }}
    >
      <h2 className="pr-14 text-[clamp(2rem,1.5rem+1.8vw,2.9rem)] leading-[1.05]! font-medium tracking-[-0.03em]! text-drexel-navy">{person ? person.name : "Add someone"}</h2>
      <div className="mt-7 grid items-start gap-x-10 gap-y-8 md:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="md:sticky md:top-8" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void choosePhoto(e.dataTransfer.files[0]); }}>
          <Portrait person={{ id: person?.id ?? 0, name, department, photo: null }} src={photo === "remove" ? null : (previewUrl ?? (person ? photoUrl(person) : null))} className="aspect-[4/5] w-full max-w-64 rounded-[1.75rem]" />
          <div className="mt-3 flex flex-wrap gap-2">
            <label className={fileBtn}>{hasPhoto ? "Change headshot" : "Add headshot"}<input type="file" accept="image/jpeg,image/png" className="sr-only" onChange={(e) => { void choosePhoto(e.target.files?.[0]); e.target.value = ""; }} /></label>
            {hasPhoto && <button type="button" className="min-h-11 px-2 font-semibold text-red-800 hover:underline" onClick={() => { setPhoto("remove"); onDirty(); }}>Remove</button>}
          </div>
          <p className="mt-2 text-[0.95rem] text-slate-600">JPG or PNG. You can also drop a photo on the picture.</p>
        </div>

        <div className="min-w-0 space-y-9">
          <Group title="On the board" note={admin ? undefined : "Ask a portal admin to change these."}>
            <fieldset disabled={!admin} className="contents">
              <Field label="First name"><input name="first_name" required={!person} defaultValue={p?.first_name ?? ""} maxLength={60} className={inputCls} onChange={(e) => !person && setName(`${e.target.value} ${(e.target.form?.elements.namedItem("last_name") as HTMLInputElement).value}`)} /></Field>
              <Field label="Last name"><input name="last_name" required={!person} defaultValue={p?.last_name ?? ""} maxLength={60} className={inputCls} onChange={(e) => !person && setName(`${(e.target.form?.elements.namedItem("first_name") as HTMLInputElement).value} ${e.target.value}`)} /></Field>
              <Field label="Full name"><input name="name" required={Boolean(person)} defaultValue={person?.name ?? ""} placeholder={name.trim()} maxLength={100} className={inputCls} /></Field>
              <Field label="Email"><input name="email" type="email" required={!person} readOnly={Boolean(person)} defaultValue={person?.email ?? ""} className={`${inputCls} read-only:bg-slate-100`} /></Field>
              <Field label="Department">
                <select name="department" value={department} onChange={(e) => setDepartment(e.target.value)} className={inputCls}><option value="">Not set</option>{departments.map((d) => <option key={d}>{d}</option>)}</select>
              </Field>
              <Field label="Position"><input name="title" defaultValue={person?.title ?? ""} maxLength={100} placeholder="Chair, Student Life" className={inputCls} /></Field>
            </fieldset>
          </Group>

          <Group title="Studies">
            <div className="sm:col-span-2">{text("college", { maxLength: 200, placeholder: "School of Engineering, Robotics and Autonomy" })}</div>
            {choice("level", LEVELS)}
            <fieldset disabled={!admin} className="text-sm">
              <legend className="font-semibold text-drexel-navy">{LABELS.graduation}</legend>
              <div className="flex gap-2">
                <select name="term" aria-label="Graduation term" defaultValue={term} className={inputCls}><option value="">Term</option>{TERMS.map((t) => <option key={t}>{t}</option>)}</select>
                <select name="year" aria-label="Graduation year" defaultValue={year} className={inputCls}><option value="">Year</option>{years.map((y) => <option key={y}>{y}</option>)}</select>
              </div>
            </fieldset>
          </Group>

          <Group title="About" note="Everyone on the board sees this.">
            <div className="sm:col-span-2"><Field label={LABELS.bio}><textarea name="bio" rows={5} maxLength={BIO_MAX} defaultValue={p?.bio ?? ""} className={inputCls} /></Field></div>
            {text("hobbies", { maxLength: 300 })}
            {text("cuisine", { maxLength: 120 })}
          </Group>

          <Group title="Just for fun" note="Optional. The Fun fact button on the Team page shows these to the board, one person at a time.">
            <div className="sm:col-span-2"><Field label={`${LABELS.fun_fact} (optional)`}><textarea name="fun_fact" rows={2} maxLength={300} defaultValue={p?.fun_fact ?? ""} placeholder="Something most people don’t know about you" className={inputCls} /></Field></div>
            <div className="text-sm sm:col-span-2">
              <span className="font-semibold text-drexel-navy">Fun picture (optional)</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                {(funPreview || (fun !== "remove" && person?.fun)) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={funPreview ?? `/api/portal/members/${person?.id}/files/fun?v=${person?.fun}`} alt="" className="size-20 rounded-2xl object-cover" />
                )}
                <label className={fileBtn}>
                  {funPreview || (fun !== "remove" && person?.fun) ? "Replace" : "Choose a picture"}
                  <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setError(null);
                    try {
                      const blob = await shrinkPhoto(file);
                      setFun({ blob, url: URL.createObjectURL(blob) });
                      onDirty();
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }} />
                </label>
                {(funPreview || (fun !== "remove" && person?.fun)) && <button type="button" className="min-h-11 px-1 text-[0.95rem] font-semibold text-red-800 hover:underline" onClick={() => { setFun("remove"); onDirty(); }}>Remove</button>}
              </div>
            </div>
          </Group>

          <Group title="Private details (optional)" note={admin ? "Each person decides whether to share these. Only they and portal admins see them." : "You don't have to share any of these. Add only what you're comfortable with; only you and portal admins see them."}>
            {text("phone", { type: "tel", maxLength: 30 })}
            {choice("coop", COOP)}
            {text("dietary", { maxLength: 300 })}
            {choice("shirt", SHIRTS)}
            <div className="text-sm">
              <span className="font-semibold text-drexel-navy">Resume (PDF, optional)</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <label className={fileBtn}>
                  {hasResume ? "Replace" : "Choose a PDF"}
                  <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (file.size > 1_900_000) return setError("That resume is too large. Save it as a PDF under 1.9 MB.");
                    setError(null);
                    setResume(file);
                  }} />
                </label>
                {hasResume && <><span className="min-w-0 text-base break-all">{hasResume}</span><button type="button" className="min-h-11 px-1 text-[0.95rem] font-semibold text-red-800 hover:underline" onClick={() => { setResume("remove"); onDirty(); }}>Remove</button></>}
              </div>
            </div>
          </Group>
        </div>
      </div>
      <div ref={alertRef}>{error && <div className="mt-6"><Notice>{error}</Notice></div>}</div>
      <div className="sticky bottom-0 -mx-5 mt-8 -mb-5 flex gap-2.5 border-t border-slate-200 bg-white px-5 py-4 sm:-mx-8 sm:-mb-8 sm:px-8">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : person ? "Save changes" : "Add to the team"}</Button>
        <Button variant="quiet" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-xl font-semibold text-drexel-navy">{title}</h3>
      {note && <p className="text-slate-600">{note}</p>}
      <div className="mt-4 grid items-start gap-x-5 gap-y-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
