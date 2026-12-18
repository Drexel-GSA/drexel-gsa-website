"use client";

import { useEffect, useRef, useState } from "react";
import { api, DEPARTMENTS, type Deadline, type Member, type TrainingData } from "./api";
import type { LibraryDoc } from "./library";
import { docHash, type DocSectionOut } from "./library-rules";
import { search, type Hit, type Section } from "./home-data";
import { shortDay } from "./horizon";
import { Icon, type IconName } from "./icons";
import { RESOURCES } from "./resources";

const KIND: Record<string, IconName> = { Page: "arrow", Resource: "resources", Department: "departments", Training: "training", Date: "calendar", Person: "team", Document: "library", Section: "library" };

/** Search everything and jump to it. Mounted only while open, so it always starts empty with fresh data. */
export function Command({ pages, go, onClose }: { pages: { id: Section; label: string }[]; go: (s: Section) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const [found, setFound] = useState<Hit[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    // Documents, and the sections of the constitution and bylaws, so "§3.1" or "president" finds the right section.
    const library = api<{ docs: LibraryDoc[] }>("/library")
      .then(async ({ docs }) => {
        const governing = docs.filter((d) => d.category === "governing").slice(0, 3);
        const parts = await Promise.all(governing.map((d) => api<{ sections: DocSectionOut[] }>(`/library/${d.id}`).then((r) => r.sections.map((s) => ({ d, s })))));
        return [
          ...docs.map((d) => ({ kind: "Document", title: d.title, detail: [d.edition, d.summary].filter(Boolean).join(". "), section: "library" as const, hash: docHash(d.slug) })),
          ...parts.flat().map(({ d, s }) => ({ kind: "Section", title: `${s.ref ? `§${s.ref} ` : ""}${s.title}`, detail: d.title, section: "library" as const, hash: docHash(d.slug, s.anchor) })),
        ];
      })
      .catch(() => [] as Hit[]);
    Promise.all([api<{ deadlines: Deadline[] }>("/deadlines"), api<{ members: Member[] }>("/members"), api<TrainingData>("/training"), library])
      .then(([d, m, t, l]) =>
        setFound([
          ...l,
          ...t.modules.map((x) => ({ kind: "Training", title: x.title, detail: x.description ?? "", section: "training" as const })),
          ...d.deadlines.map((x) => ({ kind: "Date", title: x.title, detail: [shortDay(x.due_on), x.department].filter(Boolean).join(", "), section: "calendar" as const })),
          ...m.members.filter((x) => x.active).map((x) => ({ kind: "Person", title: x.name, detail: [x.title, x.department].filter(Boolean).join(", "), section: "team" as const })),
        ]),
      )
      .catch(() => setError(true));
  }, []);

  const start: Hit[] = [
    ...RESOURCES.filter((r) => r.href || r.section).map((r) => ({ kind: "Resource", title: r.title, detail: r.detail, section: r.section ?? ("resources" as const), href: r.href })),
    ...pages.map((p) => ({ kind: "Page", title: p.label, detail: "", section: p.id })),
  ];
  const planned: Hit[] = RESOURCES.filter((r) => !r.href && !r.section).map((r) => ({ kind: "Resource", title: r.title, detail: `${r.detail} Still to add.`, section: "resources" }));
  const all = [...start, ...planned, ...DEPARTMENTS.map((x) => ({ kind: "Department", title: x, detail: "", section: "departments" as const })), ...(found ?? [])];
  const hits = query.trim() ? search(query, all) : start;
  const pick = (h: Hit | undefined) => {
    if (!h) return;
    onClose();
    if (h.href) window.open(h.href, "_blank", "noopener,noreferrer");
    else if (h.hash) window.location.hash = h.hash;
    else go(h.section);
  };
  const move = (n: number) => {
    const next = (at + n + hits.length) % Math.max(1, hits.length);
    setAt(next);
    document.getElementById(`cmd-${next}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <dialog ref={dialog} aria-label="Search the portal" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()} className="mt-[12vh]! w-[min(42rem,calc(100vw-2rem))] rounded-3xl bg-white text-slate-900 shadow-2xl">
      <div className="flex items-center gap-3 border-b border-slate-200 pr-3 pl-5">
        <Icon name="search" className="size-6 text-drexel-blue" />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="cmd-list"
          aria-activedescendant={hits.length ? `cmd-${at}` : undefined}
          aria-label="Search guides, people, dates and training"
          placeholder="Search guides, people, dates"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              move(e.key === "ArrowDown" ? 1 : -1);
            } else if (e.key === "Enter") {
              e.preventDefault();
              pick(hits[at]);
            }
          }}
          className="min-h-16 min-w-0 flex-1 bg-transparent text-xl outline-none! placeholder:text-slate-500"
        />
        <button type="button" aria-label="Close search" onClick={onClose} className="grid size-11 place-items-center rounded-full hover:bg-slate-100"><Icon name="close" /></button>
      </div>
      <ul id="cmd-list" role="listbox" aria-label="Results" className="max-h-[55vh] overflow-y-auto p-2">
        {hits.map((h, i) => (
          <li key={`${h.kind}-${h.title}-${i}`} id={`cmd-${i}`} role="option" aria-selected={i === at} onMouseMove={() => i !== at && setAt(i)} onClick={() => pick(h)} className={`flex cursor-pointer items-center gap-4 rounded-2xl px-3 py-2.5 ${i === at ? "bg-[#dfeaf6]" : ""}`}>
            <Icon name={KIND[h.kind] ?? "arrow"} className="size-5 text-drexel-blue" />
            <span className="min-w-0 flex-1"><span className="block font-semibold text-drexel-navy">{h.title}</span>{h.detail && <span className="block truncate text-[0.95rem] text-slate-600">{h.detail}</span>}</span>
            <span className="text-sm text-slate-600">{h.href ? "Opens DragonLink" : h.kind}</span>
          </li>
        ))}
      </ul>
      <p role="status" className="px-5 pb-4 text-slate-600 empty:hidden">
        {error ? "People, dates and training couldn't load, so they aren't in these results." : query.trim() && !hits.length ? (found ? `Nothing found for “${query.trim()}”.` : "Searching…") : ""}
      </p>
    </dialog>
  );
}
