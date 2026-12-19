"use client";

import { api, DEPARTMENTS, photoUrl, type Member } from "./api";
import { Avatar, hue } from "./look";
import { Notice, useLoad } from "./ui";

/** Who is in each department. The handbook pages come next. */
export function Departments() {
  const roster = useLoad(() => api<{ members: Member[] }>("/members").catch(()=>api<{members:Member[]}>("/directory")));
  if (roster.error) return <Notice>{roster.error}</Notice>;
  if (!roster.data) return <p className="text-slate-600" role="status">Loading…</p>;
  const active = roster.data.members.filter((m) => m.active);
  const names = [...new Set([...DEPARTMENTS, ...active.flatMap((m) => (m.department ? [m.department] : []))])];
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {names.map((d) => {
        const people = active.filter((m) => m.department === d);
        const c = hue(d);
        return (
          <li key={d} className="min-h-56 rounded-3xl p-6" style={{ background: c.tint }}>
            <h2 className="text-2xl font-semibold" style={{ color: c.deep }}>{d}</h2>
            {people.length ? (
              <ul className="mt-5 space-y-3">
                {people.map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <span className="rounded-full bg-white p-0.5"><Avatar name={p.name} department={d} photo={photoUrl(p)} /></span>
                    <span className="min-w-0"><span className="block font-semibold">{p.name}</span>{p.title && <span className="block text-[0.95rem]">{p.title}</span>}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5">No one listed yet.</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

