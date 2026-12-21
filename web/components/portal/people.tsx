"use client";

import { useState } from "react";
import { api, day, DEPARTMENTS, photoUrl, type Me, type Member } from "./api";
import { Icon } from "./icons";
import { hue, initials } from "./look";
import { NotionImport } from "./notion-import";
import { PersonSheet } from "./person";
import { ProfileForm } from "./profile-form";
import { missingFrom } from "./profile-fields";
import { Button, Notice, Sheet, useLoad } from "./ui";

type Open = { kind: "person"; id: number } | { kind: "new" } | { kind: "notion" } | null;

/** The board as a wall of faces. Everything about one person opens from their picture. */
export function People({ me, onMyPhoto }: { me: Me; onMyPhoto: (photo: string | null) => void }) {
  const roster = useLoad(async () => {
    const { members } = await api<{ members: Member[] }>("/members");
    const mine = members.find((m) => m.id === me.id);
    if (mine && mine.photo !== me.photo) onMyPhoto(mine.photo);
    return members;
  });
  const [open, setOpen] = useState<Open>(null);
  const [only, setOnly] = useState<string | null>(null);
  const [layout,setLayout]=useState<"cards"|"list">("cards");
  const admin = me.role === "admin";
  const members = roster.data ?? [];
  const active = members.filter((m) => m.active);
  const former = members.filter((m) => !m.active);
  const order = [...DEPARTMENTS, "Advisors", ...new Set(active.flatMap((m) => (m.department && !DEPARTMENTS.includes(m.department) && m.department !== "Advisors" ? [m.department] : [])))];
  const groups = order.filter((d) => active.some((m) => m.department === d));
  // Presidents and vice presidents first, then everyone else by name.
  const rank = (m: Member) => (/^president\b/i.test(m.title ?? "") ? 0 : /president/i.test(m.title ?? "") ? 1 : 2);
  const at = (m: Member) => (m.department ? order.indexOf(m.department) : order.length);
  const shown = active.filter((m) => !only || m.department === only).sort((a, b) => at(a) - at(b) || rank(a) - rank(b) || a.name.localeCompare(b.name));
  const person = open?.kind === "person" ? members.find((m) => m.id === open.id) : undefined;
  const close = () => setOpen(null);

  return (
    <>
      {roster.error && <Notice>{roster.error}</Notice>}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ul className="-mx-5 flex max-w-[100vw] scrollbar-none gap-1 overflow-x-auto px-5 py-1 whitespace-nowrap sm:mx-0 sm:-ml-3.5 sm:flex-wrap sm:px-0" aria-label="Show one department">
          {[null, ...groups].map((d) => (
            <li key={d ?? "all"} className="shrink-0">
              <button type="button" aria-pressed={only === d} onClick={() => setOnly(d)} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 font-semibold whitespace-nowrap transition-colors ${only === d ? "bg-drexel-navy text-white" : "text-drexel-navy hover:bg-[#e6eef7]"}`}>
                {d && <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: only === d ? hue(d).bright : hue(d).deep }} />}
                {d ?? "Everyone"}
              </button>
            </li>
          ))}
        </ul>
        {admin && (
          <div className="flex flex-wrap gap-2">
            <Button variant="quiet" className="max-sm:px-4" onClick={() => setOpen({ kind: "notion" })}>Import from Notion</Button>
            <Button className="gap-2 max-sm:px-4" onClick={() => setOpen({ kind: "new" })}><Icon name="plus" />Add someone</Button>
          </div>
        )}
      </div>

      <div className="mt-4 flex gap-2" aria-label="Roster layout"><Button variant={layout==="cards"?"primary":"quiet"} aria-pressed={layout==="cards"} onClick={()=>setLayout("cards")}>Cards</Button><Button variant={layout==="list"?"primary":"quiet"} aria-pressed={layout==="list"} onClick={()=>setLayout("list")}>List</Button></div>
      {!roster.data && !roster.error && <p role="status" className="mt-8 text-slate-600">Loading the team…</p>}
      {layout==="cards"?(
      <ul className="mt-7 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 xl:grid-cols-4 2xl:grid-cols-5">
        {shown.map((m) => (
          <li key={m.id}><Face person={m} nudge={admin || m.id === me.id} onOpen={() => setOpen({ kind: "person", id: m.id })} /></li>
        ))}
      </ul>): <div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-3">Name</th><th className="p-3">Position</th><th className="p-3">Department</th><th className="p-3">Program</th></tr></thead><tbody>{shown.map(m=><tr key={m.id} className="border-b border-slate-200"><td className="p-3"><button className="font-semibold text-drexel-blue underline" onClick={()=>setOpen({kind:"person",id:m.id})}>{m.name}</button></td><td className="p-3">{m.title??"—"}</td><td className="p-3">{m.department??"—"}</td><td className="p-3">{[m.college,m.level].filter(Boolean).join(" · ")||"—"}</td></tr>)}</tbody></table></div>}

      {admin && former.length > 0 && !only && (
        <section className="mt-14">
          <h2 className="text-[1.6rem] font-semibold text-drexel-navy">Left the board</h2>
          <ul className="mt-3">
            {former.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-6 border-t border-slate-200 py-3">
                <p><span className="font-semibold text-drexel-navy">{m.name}</span><span className="block text-slate-600">{[m.title, m.department, m.offboarded_at && `left ${day(m.offboarded_at.slice(0, 10))}`].filter(Boolean).join(", ")}</span></p>
                <Button variant="quiet" onClick={() => setOpen({ kind: "person", id: m.id })}>Check access</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {person && <PersonSheet key={person.id} person={person} me={me} departments={order} onChange={roster.reload} onClose={close} />}
      {open?.kind === "new" && <NewPerson departments={order} onSaved={(id) => { roster.reload(); setOpen({ kind: "person", id }); }} onClose={close} />}
      {open?.kind === "notion" && <NotionImport onChange={roster.reload} onClose={close} />}
    </>
  );
}

function NewPerson({ departments, onSaved, onClose }: { departments: string[]; onSaved: (id: number) => void; onClose: () => void }) {
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet label="Add someone" onClose={onClose} guard={() => !dirty || confirm("Close without saving?")}>
      <ProfileForm person={null} admin departments={departments} onDirty={() => setDirty(true)} onSaved={onSaved} onCancel={onClose} />
    </Sheet>
  );
}

function Face({ person, nudge, onOpen }: { person: Member; nudge: boolean; onOpen: () => void }) {
  const gaps = nudge ? missingFrom(person) : [];
  return (
    <button type="button" onClick={onOpen} className="group block w-full text-left">
      <Portrait person={person} className="aspect-[4/5] w-full rounded-[1.75rem]" />
      <span className="mt-3.5 block text-[1.15rem] leading-snug font-semibold text-drexel-navy group-hover:underline">{person.name}</span>
      <span className="block leading-snug text-slate-700">{person.title ?? "Position not set"}</span>
      {gaps.length > 0 && <span className="mt-2 inline-block rounded-full bg-drexel-gold/40 px-2.5 py-0.5 text-sm font-semibold text-drexel-navy">{gaps.length === 1 ? `Add ${gaps[0]}` : `${gaps.length} things to add`}</span>}
    </button>
  );
}

/** The headshot, or large initials on the department's color until there is one. */
export function Portrait({ person, className, src }: { person: Pick<Member, "id" | "name" | "department" | "photo">; className: string; src?: string | null }) {
  const c = hue(person.department);
  const url = src === undefined ? photoUrl(person) : src;
  return (
    <span className={`relative grid place-items-center overflow-hidden ${className}`} style={{ background: c.bright, color: c.deep }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- private photo served by the portal, not a site asset
        <img src={url} alt={`${person.name || "New member"}, headshot`} loading="lazy" className="absolute inset-0 size-full object-cover object-[50%_20%] transition-transform duration-500 motion-safe:group-hover:scale-[1.03]" />
      ) : (
        <span aria-hidden="true" className="text-[clamp(3.5rem,8vw,6.5rem)] leading-none font-semibold tracking-tighter">{initials(person.name) || "+"}</span>
      )}
    </span>
  );
}

