"use client";

import { officialLinks } from "@/lib/site";
import type { Resource, Section } from "./home-data";
import { Icon } from "./icons";

/** Shared by every department. Items without a link are planned and say so; this file ships publicly, so no private links here. */
export const RESOURCES: Resource[] = [
  { title: "Submit an event form", detail: "Opens GSA on DragonLink. Large events: eight weeks ahead.", href: officialLinks.dragonLink },
  { title: "Plan an event", detail: "Timeline, run sheet and sign-in sheet." },
  { title: "Buy something", detail: "Purchase requests, receipts and card rules.", section: "training" },
  { title: "Logos and templates", detail: "For posters, slides and social posts." },
  { title: "Operations Playbook", detail: "The full guide to running GSA." },
  { title: "Constitution and policies", detail: "Read, search and link to internal documents.", section: "library" },
  { title: "Board transition", detail: "Yearly handover: checklists, timeline and handover notes." },
];

export function Resources({ go, allowed }: { go: (s: Section) => void; allowed:string[] }) {
  const ready = RESOURCES.filter((r) => r.href || (r.section && allowed.includes(r.section)));
  const planned = RESOURCES.filter((r) => !r.href && !r.section);
  const card = "flex h-full w-full items-start gap-4 rounded-3xl bg-drexel-navy p-6 text-left text-white transition-colors hover:bg-drexel-blue";
  const inside = (r: Resource) => (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-semibold">{r.title}</span>
        <span className="mt-1 block text-slate-200">{r.detail}</span>
      </span>
      <Icon name={r.href ? "out" : "arrow"} className="size-6" />
    </>
  );
  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2">
        {ready.map((r) => (
          <li key={r.title}>
            {r.href ? <a className={card} href={r.href} target="_blank" rel="noreferrer">{inside(r)}</a> : <button type="button" className={card} onClick={() => go(r.section!)}>{inside(r)}</button>}
          </li>
        ))}
      </ul>
      <h2 className="mt-12 text-[1.6rem] font-semibold text-drexel-navy">Still to add</h2>
      <ul className="mt-3 grid gap-x-10 md:grid-cols-2">
        {planned.map((r) => (
          <li key={r.title} className="border-t border-slate-200 py-4">
            <p className="font-semibold text-drexel-navy">{r.title}</p>
            <p className="text-slate-600">{r.detail}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

