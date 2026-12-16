"use client";

import { useState, type ReactNode } from "react";

export type ReaderArticle = { id: string; title: string; text: string; sections: { id: string; title: string }[]; doc: string; node: ReactNode };

export function DocReader({ articles, docs }: { articles: ReaderArticle[]; docs: { id: string; title: string }[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? articles.filter((a) => `${a.title} ${a.text}`.toLowerCase().includes(q)) : articles;

  return (
    <div className="grid gap-10 lg:grid-cols-[17rem_1fr]">
      <aside className="print:hidden lg:sticky lg:top-24 lg:self-start">
        <label className="block">
          <span className="text-sm font-semibold text-drexel-navy">Search the text</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. quorum, elections, budget"
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-drexel-blue focus:outline-none focus:ring-2 focus:ring-drexel-blue/30"
          />
        </label>
        {q && <p className="mt-2 text-xs text-slate-600" aria-live="polite">{shown.length} matching article{shown.length === 1 ? "" : "s"}</p>}
        <nav aria-label="Table of contents" className="mt-6 max-h-[65vh] overflow-y-auto pr-2 text-sm">
          {docs.map((d) => (
            <div key={d.id} className="mb-5">
              <a href={`#${d.id}`} className="font-bold uppercase tracking-wide text-drexel-blue">{d.title}</a>
              <ul className="mt-2 space-y-1 border-l border-slate-200">
                {shown.filter((a) => a.doc === d.id).map((a) => (
                  <li key={a.id}>
                    <a href={`#${a.id}`} className="-ml-px block border-l-2 border-transparent py-0.5 pl-3 text-slate-700 hover:border-drexel-gold hover:text-drexel-navy">{a.title}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <button type="button" onClick={() => window.print()} className="mt-2 rounded-lg border border-drexel-navy px-3 py-1.5 font-semibold text-drexel-navy hover:bg-drexel-navy hover:text-white">
            Print
          </button>
        </nav>
      </aside>
      <div>
        {docs.map((d) => {
          const list = shown.filter((a) => a.doc === d.id);
          return (
            <div key={d.id} id={d.id} className="scroll-mt-28">
              {list.map((a) => (
                <section key={a.id} id={a.id} className="scroll-mt-28 border-b border-slate-200 py-8 first:pt-0">
                  <h2 className="text-3xl text-drexel-navy">{a.title}</h2>
                  <div className="mt-4 max-w-3xl space-y-4 text-lg leading-relaxed text-slate-800 [&_h3]:scroll-mt-28">{a.node}</div>
                </section>
              ))}
            </div>
          );
        })}
        {q && !shown.length && <p className="text-slate-600">No article mentions &ldquo;{query}&rdquo;.</p>}
      </div>
    </div>
  );
}
