"use client";

import { useMemo, useState } from "react";
import { api, day, DEPARTMENTS, photoUrl, type Me, type Member } from "./api";
import { Icon } from "./icons";
import { Avatar, hue, initials } from "./look";
import { NotionImport } from "./notion-import";
import { PersonSheet } from "./person";
import { ProfileForm } from "./profile-form";
import { missingFrom } from "./profile-fields";
import { Button, Notice, Sheet, useAction, useLoad } from "./ui";

type Open = { kind: "person"; id: number } | { kind: "new" } | { kind: "notion" } | { kind: "fun"; order: number[] } | null;
type Private = { id: number; phone: string | null; dietary: string | null; shirt: string | null; coop: string | null; whatsapp: number };

/** Every word typed must appear somewhere in what the board can see about the person. */
const matches = (m: Member, q: string) => {
  const hay = [m.name, m.title, m.department, m.college, m.level, m.graduation, m.fun_fact].filter(Boolean).join(" ").toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
};
/** A fresh order each time the Fun fact button is pressed, so everyone gets a turn before anyone repeats. */
const shuffle = <T,>(list: T[]) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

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
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"cards" | "list">(() => (typeof localStorage !== "undefined" && localStorage.getItem("gsa-team-view") === "list" ? "list" : "cards"));
  const pick = (v: "cards" | "list") => (setView(v), localStorage.setItem("gsa-team-view", v));
  const admin = me.role === "admin";
  const members = roster.data ?? [];
  const active = members.filter((m) => m.active);
  const former = members.filter((m) => !m.active);
  const order = [...DEPARTMENTS, ...new Set(active.flatMap((m) => (m.department && !DEPARTMENTS.includes(m.department) ? [m.department] : [])))];
  const groups = order.filter((d) => active.some((m) => m.department === d));
  // Presidents and vice presidents first, then everyone else by name.
  const rank = (m: Member) => (/^president\b/i.test(m.title ?? "") ? 0 : /president/i.test(m.title ?? "") ? 1 : 2);
  const at = (m: Member) => (m.department ? order.indexOf(m.department) : order.length);
  const shown = active.filter((m) => (!only || m.department === only) && matches(m, query)).sort((a, b) => at(a) - at(b) || rank(a) - rank(b) || a.name.localeCompare(b.name));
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
          <div className="flex flex-wrap gap-2 max-sm:hidden">
            <Button variant="quiet" className="max-sm:px-4" onClick={() => setOpen({ kind: "notion" })}>Import from Notion</Button>
            <Button className="gap-2 max-sm:px-4" onClick={() => setOpen({ kind: "new" })}><Icon name="plus" />Add someone</Button>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 basis-64">
          <span className="sr-only">Search the team</span>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-500" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, position, program…" className="min-h-12 w-full rounded-full border border-slate-300 bg-white pr-4 pl-12 text-base placeholder:text-slate-500 focus:border-drexel-blue focus:outline-2 focus:outline-drexel-blue" />
        </label>
        <div role="group" aria-label="Show as" className="inline-flex rounded-full bg-[#e6eef7] p-1">
          {(["cards", "list"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => pick(v)} className={`min-h-10 rounded-full px-4 font-semibold capitalize ${view === v ? "bg-white text-drexel-navy shadow-sm" : "text-drexel-navy/80"}`}>{v}</button>
          ))}
        </div>
        <Button variant="quiet" className="gap-2" onClick={() => setOpen({ kind: "fun", order: shuffle(active.filter((m) => m.fun_fact || m.fun).map((m) => m.id)) })}><span aria-hidden="true">✦</span>Fun fact</Button>
        {admin && (
          <div className="flex flex-wrap gap-2 sm:hidden">
            <Button variant="quiet" className="px-4" onClick={() => setOpen({ kind: "notion" })}>Import from Notion</Button>
            <Button className="gap-2 px-4" onClick={() => setOpen({ kind: "new" })}><Icon name="plus" />Add someone</Button>
          </div>
        )}
      </div>

      {!roster.data && !roster.error && <p role="status" className="mt-8 text-slate-600">Loading the team…</p>}
      {roster.data && !shown.length && <p className="mt-8 text-lg text-slate-700">No one matches{query ? ` “${query}”` : ""}{only ? ` in ${only}` : ""}.</p>}
      {view === "cards" ? (
        <ul className="mt-7 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 xl:grid-cols-4 2xl:grid-cols-5">
          {shown.map((m) => (
            <li key={m.id}><Face person={m} nudge={admin || m.id === me.id} onOpen={() => setOpen({ kind: "person", id: m.id })} /></li>
          ))}
        </ul>
      ) : (
        shown.length > 0 && <List people={shown} admin={admin} onOpen={(id) => setOpen({ kind: "person", id })} />
      )}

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
      {open?.kind === "fun" && <FunFacts people={active} order={open.order} me={me} onOpen={(id) => setOpen({ kind: "person", id })} onClose={close} />}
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
      <span className="relative block">
        <Portrait person={person} className="aspect-[4/5] w-full rounded-[1.75rem]" />
        {person.trained && (
          <span title="Required training done" className="absolute right-3 bottom-3 grid size-10 place-items-center rounded-full bg-drexel-gold text-drexel-navy shadow-md ring-3 ring-white">
            <Icon name="check" className="size-5" />
            <span className="sr-only">, required training done</span>
          </span>
        )}
      </span>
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

/** The team as a table. Admins also see the phone number (if the person chose to add one) and the WhatsApp group. */
function List({ people, admin, onOpen }: { people: Member[]; admin: boolean; onOpen: (id: number) => void }) {
  const extra = useLoad(() => (admin ? api<{ people: Private[] }>("/members/private") : Promise.resolve({ people: [] as Private[] })), String(admin));
  const act = useAction();
  const of = (id: number) => extra.data?.people.find((x) => x.id === id);
  const th = "px-3 py-3 text-left text-sm font-semibold whitespace-nowrap text-slate-600";
  const td = "border-t border-slate-200 px-3 py-3 align-middle";
  return (
    <div className="mt-6 overflow-x-auto rounded-3xl bg-white ring-1 ring-slate-200">
      {(extra.error || act.error) && <Notice>{extra.error ?? act.error}</Notice>}
      <table className="w-full min-w-[46rem] border-collapse">
        <thead>
          <tr>
            <th className={th}>Name</th><th className={th}>Position</th><th className={th}>Program</th><th className={th}>Graduation</th>
            {admin && <><th className={th}>Email</th><th className={th}>Phone</th><th className={th}>WhatsApp</th></>}
          </tr>
        </thead>
        <tbody>
          {people.map((m) => {
            const x = of(m.id);
            return (
              <tr key={m.id} className="hover:bg-[#f5f8fb]">
                <td className={td}>
                  <button type="button" onClick={() => onOpen(m.id)} className="flex items-center gap-3 text-left font-semibold text-drexel-navy hover:underline">
                    <Avatar name={m.name} department={m.department} photo={photoUrl(m)} size={40} />{m.name}
                  </button>
                </td>
                <td className={td}>{m.title ?? ""}<span className="block text-sm text-slate-600">{m.department}</span></td>
                <td className={`${td} max-w-64 text-sm`}>{m.college ?? ""}</td>
                <td className={`${td} text-sm whitespace-nowrap`}>{[m.level, m.graduation].filter(Boolean).join(", ")}</td>
                {admin && (
                  <>
                    <td className={`${td} text-sm`}><a className="underline underline-offset-4" href={`mailto:${m.email}`}>{m.email}</a></td>
                    <td className={`${td} text-sm whitespace-nowrap`}>{x?.phone ? <a className="underline underline-offset-4" href={`tel:${x.phone.replace(/[^\d+]/g, "")}`}>{x.phone}</a> : ""}</td>
                    <td className={`${td} text-sm whitespace-nowrap`}>
                      {!x ? "" : x.whatsapp ? <span className="font-semibold text-emerald-800">In the group</span> : (
                        <button type="button" disabled={act.busy} onClick={() => act.run(() => api("/access", { method: "POST", body: { member_id: m.id, system: "WhatsApp community" } }), extra.reload)} className="min-h-9 rounded-full bg-drexel-gold/40 px-3 font-semibold text-drexel-navy hover:bg-drexel-gold/60">Mark added</button>
                      )}
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Something fun about one board member at a time. Each click moves on to someone else. */
function FunFacts({ people, order, me, onOpen, onClose }: { people: Member[]; order: number[]; me: Me; onOpen: (id: number) => void; onClose: () => void }) {
  const deck = useMemo(() => order.map((id) => people.find((p) => p.id === id)).filter((p): p is Member => Boolean(p)), [order, people]);
  const [at, setAt] = useState(0);
  const p = deck[at % Math.max(deck.length, 1)];
  const mine = people.find((x) => x.id === me.id);
  return (
    <Sheet label="Fun facts" onClose={onClose}>
      <div className="mx-auto max-w-xl p-6 sm:p-10">
        <p className="text-sm font-semibold tracking-wide text-drexel-blue uppercase">Fun fact</p>
        {!p ? (
          <>
            <h2 className="mt-2 text-3xl font-semibold text-drexel-navy">No fun facts yet.</h2>
            <p className="mt-3 text-lg text-slate-700">Be the first: open your profile, choose Edit my profile, and add a fun fact or a fun picture.</p>
            {mine && <Button className="mt-6" onClick={() => onOpen(me.id)}>Open my profile</Button>}
          </>
        ) : (
          <div key={p.id} className="motion-safe:animate-[portal-pop_300ms_ease-out]">
            <button type="button" onClick={() => setAt((n) => n + 1)} className="group mt-4 block w-full text-left" aria-label="Show another fun fact">
              <Portrait person={p} src={p.fun ? `/api/portal/members/${p.id}/files/fun?v=${p.fun}` : undefined} className="aspect-[4/3] w-full rounded-[1.75rem]" />
            </button>
            {p.fun_fact && <p className="mt-6 text-[1.6rem] leading-snug font-medium text-drexel-navy">“{p.fun_fact}”</p>}
            <p className="mt-3 text-lg"><button type="button" className="font-semibold text-drexel-blue hover:underline" onClick={() => onOpen(p.id)}>{p.name}</button><span className="text-slate-600">{p.title ? `, ${p.title}` : ""}</span></p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button onClick={() => setAt((n) => n + 1)} disabled={deck.length < 2}>Another one</Button>
              <span className="text-sm text-slate-600">{deck.length === 1 ? "Only one so far." : `${(at % deck.length) + 1} of ${deck.length}`}</span>
            </div>
            {mine && !mine.fun_fact && !mine.fun && <p className="mt-6 text-sm text-slate-600">Add yours from your profile.</p>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
