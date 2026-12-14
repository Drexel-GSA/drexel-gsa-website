"use client";

import { useState, type ReactNode } from "react";

export type RosterMember = { key: string; name: string; role: string; department: string; bio: string | null; photo: ReactNode };

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

export function BoardRoster({ members, departments }: { members: RosterMember[]; departments: string[] }) {
  const [dept, setDept] = useState<string | null>(null);
  const shown = dept ? [dept] : departments;

  return (
    <div>
      <div role="group" aria-label="Filter by department" className="mt-6 flex flex-wrap gap-2">
        {[null, ...departments].map((d) => (
          <button key={d ?? "all"} type="button" aria-pressed={dept === d} onClick={() => setDept(d)}
            className={`min-h-11 border px-4 text-sm font-semibold ${dept === d ? "border-drexel-navy bg-drexel-navy text-white" : "border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy"}`}>
            {d ?? "All"}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">Showing {members.filter((m) => !dept || m.department === dept).length} board members</p>
      {shown.map((d) => (
        <section key={d} className="mt-8">
          <h3 className="border-l-4 border-drexel-gold pl-3 text-2xl text-drexel-navy">{d}</h3>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {members.filter((m) => m.department === d).map((m) => (
              <li key={m.key} className="flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm">
                <div className="flex items-center gap-4">
                  {m.photo ?? (
                    <span aria-hidden="true" className="font-display flex size-16 shrink-0 items-center justify-center rounded-full bg-drexel-navy text-2xl text-drexel-gold">
                      {initials(m.name)}
                    </span>
                  )}
                  <div>
                    <p className="text-lg font-semibold text-drexel-navy">{m.name}</p>
                    <p className="text-slate-700">{m.role}</p>
                  </div>
                </div>
                {m.bio && (
                  <details className="group mt-4">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-drexel-blue">
                      <span className="group-open:hidden">Read bio</span><span className="hidden group-open:inline">Hide bio</span>
                      <span className="sr-only"> for {m.name}</span>
                    </summary>
                    <p className="mt-2 leading-relaxed text-slate-700">{m.bio}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
