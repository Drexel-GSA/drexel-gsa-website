"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ExternalIcon } from "./page-header";

const noBar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const fade = "[mask-image:linear-gradient(to_right,transparent,black_1.25rem,black_calc(100%-2.5rem),transparent)]";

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
    `inline-flex min-h-11 shrink-0 items-center gap-2 border px-4 text-sm whitespace-nowrap font-semibold transition-colors motion-reduce:transition-none ${
      selected ? "border-drexel-navy bg-drexel-navy text-white" : "border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy"}`;

  return (
    <div>
      <div className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <div className="relative flex-1">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute bottom-3.5 left-4 size-5 text-slate-500"><circle cx="9" cy="9" r="6" /><path d="m14 14 4 4" /></svg>
            <label htmlFor="directory-search" className="block text-sm font-semibold text-drexel-navy">Search {noun}</label>
            <input
              id="directory-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, description or audience"
              className="mt-2 min-h-12 w-full border border-slate-400 bg-white pr-3 pl-11 text-base transition-shadow focus:border-drexel-navy focus:shadow-[0_0_0_3px_rgb(255_198_0/0.45)] focus:outline-none"
            />
          </div>
          {allowAlphabetical && (
            <div>
              <label htmlFor="directory-sort" className="block text-sm font-semibold text-drexel-navy">Sort</label>
              <select id="directory-sort" value={sort} onChange={(e) => setSort(e.target.value as "category" | "az")}
                className="mt-2 min-h-12 border border-slate-400 bg-white px-3">
                <option value="category">By category</option>
                <option value="az">A–Z</option>
              </select>
            </div>
          )}
          {filtered && (
            <button type="button" onClick={clear} className="min-h-12 border border-drexel-navy px-4 font-semibold text-drexel-navy hover:bg-drexel-navy hover:text-white">
              Clear filters
            </button>
          )}
        </div>
        <fieldset className="mt-5 min-w-0">
          <legend className="text-sm font-semibold text-drexel-navy">Category</legend>
          <div className={`-mx-5 mt-2 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 ${noBar} ${fade} sm:[mask-image:none]`}>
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
        <p aria-live="polite" className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-700">
          Showing <strong className="text-drexel-navy">{results.length}</strong> of {entries.length} {noun}
        </p>
      </div>

      {groups.length > 1 && (
        <nav aria-label="Jump to category" className="sticky top-[var(--header-h,0px)] z-10 -mx-5 mt-8 border-b border-slate-200 bg-canvas/90 py-3 backdrop-blur-md sm:-mx-8">
          <ul className={`flex gap-2 overflow-x-auto px-5 sm:px-8 ${noBar} ${fade}`}>
            {groups.map(([c]) => (
              <li key={c}>
                <button type="button" onClick={() => jump(c)} aria-current={active === c ? "true" : undefined}
                  className={`${chip(active === c)} ${active === c ? "shadow-[inset_0_-3px_0_var(--color-drexel-gold)]" : ""}`}>
                  {c}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {results.length === 0 ? (
        <div className="mt-10 flex flex-col items-center border border-dashed border-slate-300 bg-white px-6 py-14 text-center motion-safe:animate-fade-up">
          <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-canvas text-drexel-navy ring-4 ring-drexel-gold/30">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-7"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4M8 11h6" /></svg>
          </span>
          <p className="mt-5 text-2xl text-drexel-navy font-display">No {noun} match {query ? <>&ldquo;{query}&rdquo;</> : "these filters"}</p>
          <p className="mt-2 max-w-sm text-slate-600">Try a shorter search term or a different category.</p>
          <button type="button" onClick={clear} className="mt-6 min-h-11 bg-drexel-navy px-5 font-semibold text-white transition-colors hover:bg-drexel-blue">Clear filters</button>
        </div>
      ) : sort === "az" ? (
        <CardGrid items={results} showCategory />
      ) : (
        groups.map(([c, items]) => (
          <section key={c} id={slug(c)} data-category={c} aria-labelledby={`${slug(c)}-h`} className="mt-14 scroll-mt-[calc(var(--header-h,0px)+5.5rem)]">
            <h2 id={`${slug(c)}-h`} className="flex items-baseline gap-3 text-[clamp(1.75rem,1.5vw+1rem,2.25rem)] leading-none text-drexel-navy">
              {c} <span className="bg-drexel-gold px-2 py-0.5 font-sans text-sm font-bold text-drexel-navy">{items.length}</span>
              <span aria-hidden="true" className="h-px flex-1 self-center bg-slate-200" />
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
    <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ id, title, description, audience, href, category }, i) => (
        <li key={id} style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
          className="group relative flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm transition duration-300 ease-out focus-within:shadow-lg hover:shadow-lg motion-safe:animate-fade-up motion-safe:hover:-translate-y-1">
          {showCategory && <p className="mb-2 self-start bg-canvas px-2 py-1 text-xs font-bold tracking-[0.12em] text-drexel-blue uppercase">{category}</p>}
          <h3 className="text-2xl leading-[1.1] text-balance text-drexel-navy">
            {href ? (
              <a href={href} className="after:absolute after:inset-0 focus-visible:outline-none after:focus-visible:outline-3 after:focus-visible:outline-offset-2 after:focus-visible:outline-drexel-blue">
                {title}
                <span className="sr-only"> (Opens official page)</span>
              </a>
            ) : title}
          </h3>
          <p className="mt-3 line-clamp-3 flex-1 leading-relaxed text-slate-700">{description}</p>
          {(audience || href) && (
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm">
              <span className="font-semibold text-slate-600">{audience ? <>For {audience}</> : null}</span>
              {href && (
                <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-drexel-blue">
                  Visit <ExternalIcon className="size-4 transition-transform duration-300 ease-out motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5" />
                </span>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
