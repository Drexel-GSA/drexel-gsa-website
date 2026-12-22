"use client";

import { useState, type ReactNode } from "react";
import { AccessRegister } from "./access";
import { api, day, type Me, type Member } from "./api";
import { Icon } from "./icons";
import { hue } from "./look";
import { Portrait } from "./people";
import { LABELS, PRIVATE_FIELDS, type Profile } from "./profile-fields";
import { ProfileForm } from "./profile-form";
import { Button, Notice, Sheet, useAction, useLoad } from "./ui";

export type Loaded = { profile: Profile; resume: { name: string | null; size: number; updated_at: string } | null };

/** One person: what the board sees, what only they and admins see, and their access. */
export function PersonSheet({ person, me, departments, onChange, onClose, accountPermissions }: { person: Member; me: Me; departments: string[]; onChange: () => void; onClose: () => void; accountPermissions?: { edit: boolean; access: boolean } }) {
  const details = useLoad(() => api<Loaded>(`/members/${person.id}/profile`));
  const act = useAction();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [checklist, setChecklist] = useState<{ openAccess: { system: string; level: string | null }[]; officeOutstanding: number } | null>(null);
  const admin = me.role === "admin";
  const mine = admin || me.id === person.id;
  // The account shortcut is self-service only; organizational security/identity stays in Team.
  const canEdit = mine && (accountPermissions?.edit ?? true);
  const manage = admin && !accountPermissions;
  const p = details.data?.profile;
  const stop = () => {
    setEditing(false);
    setDirty(false);
  };
  const guard = () => !dirty || confirm("Close without saving your changes?");

  if (editing && details.data) {
    return (
      <Sheet label={`Edit ${person.name}`} onClose={onClose} guard={guard}>
        <ProfileForm
          person={person}
          loaded={details.data}
          admin={manage}
          departments={departments}
          onDirty={() => setDirty(true)}
          onCancel={() => guard() && stop()}
          onSaved={() => {
            stop();
            details.reload();
            onChange();
          }}
        />
      </Sheet>
    );
  }

  const row = (label: string, value: ReactNode) =>
    value ? (
      <div key={label} className="border-t border-slate-200 py-3">
        <dt className="text-[0.95rem] text-slate-600">{label}</dt>
        <dd className="text-lg break-words text-drexel-navy">{value}</dd>
      </div>
    ) : null;

  return (
    <Sheet label={person.name} onClose={onClose}>
      <div className="grid items-start gap-x-10 gap-y-7 p-5 sm:p-8 md:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="md:sticky md:top-8">
          <Portrait person={person} className="aspect-[4/5] w-full max-w-80 rounded-[1.75rem]" />
        </div>
        <div className="min-w-0">
          {person.department && <p className="inline-block rounded-full px-3 py-1 font-semibold" style={{ background: hue(person.department).tint, color: hue(person.department).deep }}>{person.department}</p>}
          <h2 className="mt-3 pr-12 text-[clamp(2.1rem,1.5rem+2.2vw,3.25rem)] leading-[1.04]! font-medium tracking-[-0.035em]! text-drexel-navy">{person.name}</h2>
          <p className="mt-1.5 text-xl text-slate-700">{person.title ?? "Position not set"}{person.active ? "" : `, left ${day(person.offboarded_at?.slice(0, 10))}`}</p>
          {mine && Boolean(person.active) && (
            <div className="mt-5 flex flex-wrap gap-2.5">
              {canEdit && <Button disabled={!details.data} onClick={() => setEditing(true)}>{me.id === person.id ? "Edit my profile" : "Edit profile"}</Button>}
              {details.data?.resume && <a className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#e6eef7] px-5 text-[0.95rem] font-semibold text-drexel-navy hover:bg-[#d3e1f0]" href={`/api/portal/members/${person.id}/files/resume`}><Icon name="receipt" />Download resume</a>}
            </div>
          )}
          {details.error && <div className="mt-5"><Notice>{details.error}</Notice></div>}
          {p?.bio && <p className="mt-6 max-w-prose text-lg whitespace-pre-line">{p.bio}</p>}

          <dl className="mt-6 grid gap-x-8 sm:grid-cols-2">
            {row(LABELS.college, p?.college)}
            {row("Degree", [p?.level, p?.graduation && `graduating ${p.graduation}`].filter(Boolean).join(", "))}
            {Boolean(person.active) && row(LABELS.email, <a className="underline underline-offset-4" href={`mailto:${person.email}`}>{person.email}</a>)}
            {row(LABELS.hobbies, p?.hobbies)}
            {row(LABELS.cuisine, p?.cuisine)}
            {row(LABELS.fun_fact, p?.fun_fact)}
          </dl>

          {mine && p && Boolean(person.active) && (
            <section className="mt-7 rounded-3xl bg-[#f2f5f9] p-5 sm:p-6">
              <h3 className="text-xl font-semibold text-drexel-navy">Private details</h3>
              <p className="text-slate-600">{me.id === person.id ? "Only you and portal admins see these." : `Only ${person.name.split(" ")[0]} and portal admins see these.`}</p>
              <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
                {PRIVATE_FIELDS.map((f) => row(LABELS[f], p[f]))}
              </dl>
              {!PRIVATE_FIELDS.some((f) => p[f]) && <p className="mt-3">Nothing added yet.</p>}
            </section>
          )}

          {(admin || me.id === person.id) && (accountPermissions?.access ?? true) && <div className="mt-8"><AccessRegister person={person} admin={manage} /></div>}

          {manage && (
            <section className="mt-9 border-t border-slate-200 pt-6">
              {act.error && <Notice>{act.error}</Notice>}
              {checklist && (
                <div className="mb-5 rounded-2xl bg-drexel-gold/25 p-4">
                  <p className="font-semibold">{person.name} can no longer sign in, and their profile, photo and resume are deleted.</p>
                  <p className="mt-1">{checklist.openAccess.length ? `Now remove their access in ${checklist.openAccess.map((g) => g.system).join(", ")}, then mark each one removed above.` : "No external system access is recorded as open."}</p>
                  <p className="mt-1">{checklist.officeOutstanding ? `${checklist.officeOutstanding} office access records still need review. Close pending requests or confirm cards, keys and codes were removed in Office access.` : "No outstanding office access records."}</p>
                  <p className="mt-1">Continue the leaving checklist in Team → Joining &amp; leaving. Confirm Cloudflare and Notion access separately.</p>
                </div>
              )}
              {person.active ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex min-h-11 items-center gap-2.5 pr-4 font-semibold">
                    <input type="checkbox" checked={person.role === "admin"} disabled={act.busy||!me.superAdmin} onChange={(e) => act.run(() => api(`/members/${person.id}`, { method: "PATCH", body: { role: e.target.checked ? "admin" : "officer" } }), onChange)} />
                    Portal admin
                  </label>
                  {person.id !== me.id && (person.role!=="admin"||me.superAdmin) && (
                    <Button
                      variant="danger"
                      disabled={act.busy}
                      onClick={() => {
                        if (!confirm(`End ${person.name}'s time on the board?\n\nThey lose portal access now. Their profile, photo and resume are deleted and can't be brought back. Their name, position and dates are kept.`)) return;
                        act.run(async () => setChecklist((await api<{ openAccess: { system: string; level: string | null }[]; officeOutstanding: number }>(`/members/${person.id}/offboard`, { method: "POST" }))), () => {
                          details.reload();
                          onChange();
                        });
                      }}
                    >
                      Remove from the board
                    </Button>
                  )}
                </div>
              ) : (
                <Button variant="quiet" disabled={act.busy||(person.role==="admin"&&!me.superAdmin)} onClick={() => act.run(() => api(`/members/${person.id}`, { method: "PATCH", body: { active: true } }), onChange)}>Bring back to the board</Button>
              )}
            </section>
          )}
        </div>
      </div>
    </Sheet>
  );
}

