"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ExternalIcon } from "./page-header";

export type BrowserEntry = {
  id: string;
  title: string;
  category: string;
  description: string;
  audience: string | null;
  href: string | null;
};

const slug = (value: string) => `cat-${value.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

export function DirectoryBrowser({ entries, noun, allowAlphabetical }: {
  entries: BrowserEntry[];
  noun: string;
  allowAlphabetical?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [sort, setSort] = useState<"category" | "az">("category");
  const [active, setActive] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) map.set(e.category, (map.get(e.category) ?? 0) + 1);
    return Array.from(map).sort(([a], [b]) => a.localeCompare(b));
  }, [entries]);

  const results = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return entries
      .filter((e) => !category || e.category === category)
      .filter((e) => !q || [e.title, e.description, e.audience ?? ""].some((t) => t.toLowerCase().includes(q)))
      .toSorted((a, b) => sort === "az"
        ? a.title.localeCompare(b.title)
        : a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
  }, [entries, deferredQuery, category, sort]);

  const groups = useMemo(
    () => sort === "az" ? [] : Array.from(Map.groupBy(results, (e) => e.category)),
    [results, sort],
  );
  const groupKey = groups.map(([c]) => c).join("|");

  useEffect(() => {
    if (!groupKey) return;
    const targets = groupKey.split("|").map((c) => document.getElementById(slug(c))).filter((n) => n !== null);
    const observer = new IntersectionObserver((items) => {
      const visible = items.filter((i) => i.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.getAttribute("data-category"));
    }, { rootMargin: `-${(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0) + 120}px 0px -55% 0px` });
    targets.forEach((t) => observer.observe(t));
    return () => observer.disconnect();
  }, [groupKey]);

  const filtered = query !== "" || category !== null;
  const clear = () => { setQuery(""); setCategory(null); };
  const jump = (c: string) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(slug(c))?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    setActive(c);
  };

  const chip = (selected: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center gap-2 border px-4 text-sm font-semibold transition-colors motion-reduce:transition-none ${
      selected ? "border-drexel-navy bg-drexel-navy text-white" : "border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy"}`;

  return (
    <div className="mt-10">
      <div className="border border-slate-200 border-l-4 border-l-drexel-gold bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label htmlFor="directory-search" className="block text-sm font-semibold text-drexel-navy">Search {noun}</label>
            <input
              id="directory-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, description or audience"
              className="mt-1 min-h-11 w-full border border-slate-400 px-3"
            />
          </div>
          {allowAlphabetical && (
            <div>
              <label htmlFor="directory-sort" className="block text-sm font-semibold text-drexel-navy">Sort</label>
              <select id="directory-sort" value={sort} onChange={(e) => setSort(e.target.value as "category" | "az")}
                className="mt-1 min-h-11 border border-slate-400 bg-white px-3">
                <option value="category">By category</option>
                <option value="az">A–Z</option>
              </select>
            </div>
          )}
          {filtered && (
            <button type="button" onClick={clear} className="min-h-11 border border-drexel-navy px-4 font-semibold text-drexel-navy hover:bg-drexel-navy hover:text-white">
              Clear filters
            </button>
          )}
        </div>
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-drexel-navy">Category</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" aria-pressed={category === null} onClick={() => setCategory(null)} className={chip(category === null)}>
              All <span className="text-xs opacity-80">{entries.length}</span>
            </button>
            {counts.map(([c, n]) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)} className={chip(category === c)}>
                {c} <span className="text-xs opacity-80">{n}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <p aria-live="polite" className="mt-4 text-sm text-slate-700">
          Showing {results.length} of {entries.length} {noun}
        </p>
      </div>

      {groups.length > 1 && (
        <nav aria-label="Jump to category" className="sticky top-[var(--header-h,0px)] z-10 -mx-5 mt-6 border-y border-slate-200 bg-canvas/95 px-5 py-2 backdrop-blur sm:mx-0 sm:px-0">
          <ul className="flex gap-2 overflow-x-auto pb-1">
            {groups.map(([c]) => (
              <li key={c}>
                <button type="button" onClick={() => jump(c)} aria-current={active === c ? "true" : undefined}
                  className={`${chip(active === c)} ${active === c ? "border-b-4 border-b-drexel-gold" : ""}`}>
                  {c}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {results.length === 0 ? (
        <div className="mt-8 border border-dashed border-slate-400 bg-white p-8 text-center">
          <p className="text-lg font-semibold text-drexel-navy">No {noun} match your search.</p>
          <button type="button" onClick={clear} className="mt-3 min-h-11 font-semibold underline">Clear filters</button>
        </div>
      ) : sort === "az" ? (
        <CardGrid items={results} showCategory />
      ) : (
        groups.map(([c, items]) => (
          <section key={c} id={slug(c)} data-category={c} aria-labelledby={`${slug(c)}-h`} className="mt-10 scroll-mt-[calc(var(--header-h,0px)+4rem)]">
            <h2 id={`${slug(c)}-h`} className="text-3xl text-drexel-navy">
              {c} <span className="text-lg text-slate-600">({items.length})</span>
            </h2>
            <CardGrid items={items} />
          </section>
        ))
      )}
    </div>
  );
}

function CardGrid({ items, showCategory }: { items: BrowserEntry[]; showCategory?: boolean }) {
  return (
    <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ id, title, description, audience, href, category }) => (
        <li key={id} className="relative flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm transition-shadow hover:shadow-md focus-within:shadow-md motion-reduce:transition-none">
          {showCategory && <p className="text-xs font-semibold tracking-wider text-drexel-blue uppercase">{category}</p>}
          <h3 className="text-xl text-drexel-navy">
            {href ? (
              <a href={href} className="inline-flex items-start gap-2 after:absolute after:inset-0 hover:underline">
                {title}
                <ExternalIcon className="mt-1 size-4 shrink-0" />
                <span className="sr-only"> (Opens official page)</span>
              </a>
            ) : title}
          </h3>
          <p className="mt-2 flex-1 leading-relaxed text-slate-700">{description}</p>
          {audience && <p className="mt-3 text-sm font-semibold text-slate-600">For: {audience}</p>}
        </li>
      ))}
    </ul>
  );
}
