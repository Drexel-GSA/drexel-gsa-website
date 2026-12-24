"use client";

import { useEffect, useRef, useState } from "react";
import { anchorOf, initials, type BoardPerson } from "@/lib/board";

/** Portrait, or a designed monogram when there is no photo yet. */
function Portrait({ p, sizes, className = "", top = false }: { p: BoardPerson; sizes: string; className?: string; top?: boolean }) {
  if (p.photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.photo.src} srcSet={p.photo.srcSet} sizes={sizes} alt={p.photo.alt} loading="lazy" decoding="async" className={`size-full object-cover ${className}`} />;
  }
  return (
    <span aria-hidden="true" className={`relative flex size-full justify-center overflow-hidden bg-drexel-navy ${top ? "items-start pt-[22%]" : "items-center"} ${className}`}>
      <span className="absolute inset-0 opacity-[0.12] [background-image:radial-gradient(rgb(255_198_0)_1px,transparent_1px)] [background-size:14px_14px]" />
      <span className="absolute -right-10 -bottom-10 size-40 rounded-full border-[18px] border-drexel-gold/20" />
      <span className="font-display relative text-[clamp(2.5rem,6vw,4.5rem)] leading-none text-drexel-gold">{initials(p.name)}</span>
    </span>
  );
}

/** The full profile, in a dialog. */
function Profile({ p, onClose }: { p: BoardPerson | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (p && !d.open) d.showModal();
    if (!p && d.open) d.close();
  }, [p]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-labelledby="profile-name"
      className="m-auto w-[min(56rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-hidden rounded-none bg-white p-0 shadow-2xl backdrop:bg-drexel-navy/70 backdrop:backdrop-blur-sm">
      {p && (
        <div className="grid max-h-[calc(100dvh-2rem)] overflow-y-auto sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="aspect-[4/5] sm:aspect-auto sm:min-h-full"><Portrait p={p} sizes="(min-width: 640px) 22rem, 100vw" /></div>
          <div className="relative border-t-4 border-drexel-gold p-6 sm:border-t-0 sm:border-l-4 sm:p-9">
            <button type="button" onClick={onClose} className="absolute top-3 right-3 inline-flex size-11 items-center justify-center text-drexel-navy hover:bg-slate-100 focus-visible:outline-3 focus-visible:outline-drexel-blue" aria-label="Close">
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
            <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">{p.department}</p>
            <h3 id="profile-name" className="mt-2 pr-10 text-[clamp(1.9rem,2vw+1rem,2.6rem)] leading-none text-drexel-navy">{p.name}</h3>
            <p className="mt-2 text-lg font-semibold text-drexel-blue">{p.role}</p>
            {p.bio ? <p className="mt-6 leading-relaxed whitespace-pre-line text-slate-700">{p.bio}</p> : <p className="mt-6 text-slate-600">Bio coming soon.</p>}
          </div>
        </div>
      )}
    </dialog>
  );
}

/** A tall portrait tile; the whole tile opens the profile. */
function Tile({ p, open, i }: { p: BoardPerson; open: () => void; i: number }) {
  return (
    <li className="motion-safe:animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
      <button type="button" onClick={open} className="group relative block aspect-[4/5] w-full overflow-hidden bg-slate-200 text-left shadow-sm outline-offset-4 transition duration-300 hover:shadow-xl focus-visible:outline-3 focus-visible:outline-drexel-blue motion-safe:hover:-translate-y-1">
        <Portrait p={p} top sizes="(min-width: 1024px) 18rem, (min-width: 640px) 30vw, 50vw" className="transition duration-500 group-hover:scale-[1.04]" />
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-drexel-navy via-drexel-navy/85 to-transparent px-4 pt-16 pb-4">
          <span className="block text-lg leading-tight font-semibold text-white sm:text-xl">{p.name}</span>
          <span className="mt-1 block text-sm font-semibold text-drexel-gold">{p.role}</span>
        </span>
        <span aria-hidden="true" className="absolute top-3 right-3 flex size-9 translate-y-1 items-center justify-center bg-drexel-gold text-drexel-navy opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M10 4v12M4 10h12" /></svg>
        </span>
        <span className="sr-only">. Read {p.name}&apos;s profile</span>
      </button>
    </li>
  );
}

/** Large featured card for the Executive Board. */
function Featured({ p, open }: { p: BoardPerson; open: () => void }) {
  return (
    <li className="grid overflow-hidden bg-white shadow-sm ring-1 ring-slate-200 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] motion-safe:animate-fade-up">
      <div className="aspect-[4/5] sm:aspect-auto"><Portrait p={p} sizes="(min-width: 1024px) 16rem, (min-width: 640px) 40vw, 100vw" /></div>
      <div className="flex flex-col border-t-4 border-drexel-gold p-6 sm:border-t-0 sm:border-l-4 sm:p-7">
        <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">{p.role}</p>
        <h3 className="mt-2 text-[clamp(1.7rem,1.5vw+1rem,2.3rem)] leading-none text-drexel-navy">{p.name}</h3>
        {p.bio && <p className="mt-4 line-clamp-5 leading-relaxed text-slate-700">{p.bio}</p>}
        <button type="button" onClick={open} className="mt-auto inline-flex min-h-11 items-center gap-2 self-start pt-4 font-semibold text-drexel-blue hover:text-drexel-navy">
          {p.bio ? "Read full profile" : "View profile"}<span className="sr-only"> for {p.name}</span><span aria-hidden="true">→</span>
        </button>
      </div>
    </li>
  );
}

export function BoardDirectory({ people, departments }: { people: BoardPerson[]; departments: string[] }) {
  const [open, setOpen] = useState<BoardPerson | null>(null);
  return (
    <>
      <nav aria-label="Departments" className="sticky top-[var(--header-h,0px)] z-20 -mx-5 border-b border-slate-200 bg-canvas/95 px-5 backdrop-blur sm:-mx-8 sm:px-8">
        <ul className="flex gap-1 overflow-x-auto py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {departments.map((d) => (
            <li key={d} className="shrink-0">
              <a href={`#${anchorOf(d)}`} className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-semibold whitespace-nowrap text-drexel-navy hover:bg-white hover:text-drexel-blue">
                {d}<span className="bg-white px-1.5 text-xs text-slate-600 ring-1 ring-slate-200">{people.filter((p) => p.department === d).length}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {departments.map((d) => {
        const list = people.filter((p) => p.department === d);
        const exec = /executive/i.test(d);
        return (
          <section key={d} id={anchorOf(d)} aria-labelledby={`${anchorOf(d)}-title`} className="scroll-mt-40 pt-14 first-of-type:pt-10">
            <div className="flex items-end gap-4">
              <h2 id={`${anchorOf(d)}-title`} className="text-[clamp(1.8rem,2vw+1rem,2.6rem)] leading-none text-drexel-navy">{d}</h2>
              <span aria-hidden="true" className="mb-2 h-1 flex-1 bg-gradient-to-r from-drexel-gold to-transparent" />
            </div>
            {exec ? (
              <ul className="mt-6 grid gap-6 lg:grid-cols-2">{list.map((p) => <Featured key={p.key} p={p} open={() => setOpen(p)} />)}</ul>
            ) : (
              <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">{list.map((p, i) => <Tile key={p.key} p={p} i={i} open={() => setOpen(p)} />)}</ul>
            )}
          </section>
        );
      })}
      <Profile p={open} onClose={() => setOpen(null)} />
    </>
  );
}
