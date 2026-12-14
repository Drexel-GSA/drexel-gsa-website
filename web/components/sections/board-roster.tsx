"use client";

import { useId, useState, type ReactNode } from "react";

export type RosterMember = { key: string; name: string; role: string; department: string; bio: string | null; photo: ReactNode };

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

export function BoardRoster({ members, departments }: { members: RosterMember[]; departments: string[] }) {
  const [dept, setDept] = useState<string | null>(null);
  const shown = dept ? [dept] : departments;
  const count = members.filter((m) => !dept || m.department === dept).length;

  return (
    <div>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filter by department" className="chip-row min-w-0 -mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          {[null, ...departments].map((d) => {
            const on = dept === d;
            const n = d ? members.filter((m) => m.department === d).length : members.length;
            return (
              <button key={d ?? "all"} type="button" aria-pressed={on} onClick={() => setDept(d)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2 border px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-200 ${on ? "border-drexel-navy bg-drexel-navy text-white" : "border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy"}`}>
                {d ?? "All"}
                <span className={`min-w-6 px-1.5 py-0.5 text-center text-xs ${on ? "bg-drexel-gold text-drexel-navy" : "bg-slate-100 text-slate-700"}`}>{n}</span>
              </button>
            );
          })}
        </div>
        <p aria-live="polite" className="text-sm text-slate-600">Showing {count} board member{count === 1 ? "" : "s"}</p>
      </div>
      {shown.map((d) => (
        <section key={d} className="mt-10">
          <h3 className="flex items-center gap-4 text-2xl text-drexel-navy">
            {d}
            <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
          </h3>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {members.filter((m) => m.department === d).map((m, i) => (
              <MemberCard key={m.key} member={m} index={i} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MemberCard({ member: m, index }: { member: RosterMember; index: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
      className="flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm transition duration-300 ease-out hover:shadow-lg motion-safe:animate-fade-up motion-safe:hover:-translate-y-1"
    >
      <div className="flex items-center gap-4">
        {m.photo ?? (
          <span aria-hidden="true" className="font-display flex size-20 shrink-0 items-center justify-center rounded-full bg-drexel-navy text-2xl text-drexel-gold ring-4 ring-drexel-gold/25">
            {initials(m.name)}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-xl leading-tight font-semibold text-balance text-drexel-navy">{m.name}</p>
          <p className="mt-1 text-sm font-semibold tracking-wide text-drexel-blue">{m.role}</p>
        </div>
      </div>
      {m.bio && (
        <div className="mt-4 border-t border-slate-100 pt-2">
          <div id={id} className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
            <div className="overflow-hidden" inert={!open}>
              <p className="pt-2 pb-1 leading-relaxed whitespace-pre-line text-slate-700">{m.bio}</p>
            </div>
          </div>
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
            className="group inline-flex min-h-11 items-center gap-2 font-semibold text-drexel-blue hover:text-drexel-navy">
            {open ? "Hide bio" : "Read bio"}<span className="sr-only"> for {m.name}</span>
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.25" className={`size-4 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}>
              <path d="M5 8l5 5 5-5" />
            </svg>
          </button>
        </div>
      )}
    </li>
  );
}
