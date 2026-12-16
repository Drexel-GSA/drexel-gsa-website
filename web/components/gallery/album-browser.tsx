"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { Album } from "@/lib/gallery";
import { Slideshow } from "./slideshow";

/** Year filter, album grid, and a full-screen slideshow for one album. */
export function AlbumBrowser({ albums }: { albums: Album[] }) {
  const years = useMemo(() => [...new Set(albums.map((a) => a.year))], [albums]);
  const [year, setYear] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const shown = year === "all" ? albums : albums.filter((a) => a.year === year);
  const open = albums.find((a) => a.id === openId) ?? null;
  const total = shown.reduce((n, a) => n + a.photos.length, 0);

  const show = (id: string, btn: HTMLButtonElement) => {
    opener.current = btn;
    setOpenId(id);
    dialogRef.current?.showModal();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <fieldset className="min-w-0">
          <legend className="sr-only">Show albums from</legend>
          <div className="flex flex-wrap gap-2">
            {["all", ...years].map((y) => (
              <button
                key={y}
                type="button"
                aria-pressed={year === y}
                onClick={() => setYear(y)}
                className={`min-h-11 border px-4 text-sm font-semibold whitespace-nowrap motion-safe:transition-colors ${year === y ? "border-drexel-navy bg-drexel-navy text-white" : "border-slate-300 bg-white text-slate-800 hover:border-drexel-navy"}`}
              >
                {y === "all" ? "All years" : y}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-slate-600" aria-live="polite">
          <strong className="text-slate-900">{shown.length}</strong> albums · <strong className="text-slate-900">{total}</strong> photos
        </p>
      </div>

      <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((a, i) => {
          const [c1, c2, c3] = a.photos;
          return (
            <li key={a.id} className="motion-safe:animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <article className="group relative flex h-full flex-col border border-slate-200 bg-white shadow-sm motion-safe:transition motion-safe:duration-300 hover:-translate-y-1 hover:shadow-lg">
                <div className="grid aspect-[4/3] grid-cols-3 grid-rows-2 gap-0.5 overflow-hidden bg-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c1.src} alt="" loading="lazy" className={`h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-105 ${c2 ? "col-span-2 row-span-2" : "col-span-3 row-span-2"}`} />
                  {c2 && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c2.src} alt="" loading="lazy" className={`h-full w-full object-cover ${c3 ? "" : "row-span-2"}`} />
                  )}
                  {c3 && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c3.src} alt="" loading="lazy" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="text-xs font-bold tracking-[0.16em] text-drexel-blue uppercase">
                    {a.dateLabel || a.year}
                    {a.category ? ` · ${a.category}` : ""}
                  </p>
                  <h3 className="mt-2 text-2xl leading-[1.1] text-balance">{a.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{a.photos.length} photos</p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <button
                      type="button"
                      onClick={(e) => show(a.id, e.currentTarget)}
                      className="inline-flex min-h-11 items-center gap-2 bg-drexel-gold px-4 font-display font-bold tracking-wide text-drexel-navy uppercase hover:bg-drexel-navy hover:text-white"
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                      Slideshow<span className="sr-only">: {a.title}</span>
                    </button>
                    <Link href={a.href} className="inline-flex min-h-11 items-center border border-slate-300 px-4 text-sm font-semibold text-drexel-blue hover:border-drexel-blue">
                      Event page<span className="sr-only">: {a.title}</span>
                    </Link>
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={open ? `${open.title} photos` : "Photos"}
        onClose={() => {
          setOpenId(null);
          opener.current?.focus();
        }}
        onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black"
      >
        {open && (
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-xl font-bold tracking-wide uppercase sm:text-2xl">{open.title}</p>
                <p className="text-sm text-slate-300">{open.dateLabel}</p>
              </div>
              <Link href={open.href} className="hidden min-h-11 items-center border border-white/40 px-4 text-sm font-semibold hover:border-drexel-gold hover:text-drexel-gold sm:inline-flex">
                Event page
              </Link>
              <button type="button" onClick={() => dialogRef.current?.close()} className="inline-flex size-11 items-center justify-center border border-white/40 hover:border-drexel-gold hover:text-drexel-gold" aria-label="Close slideshow" autoFocus>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <Slideshow
              key={open.id}
              label={`${open.title} photos`}
              fit="contain"
              className="min-h-0 flex-1 bg-transparent"
              slides={open.photos.map((p) => ({ src: p.full, alt: p.alt, subtitle: p.credit ? `Photo: ${p.credit}` : undefined }))}
            />
          </div>
        )}
      </dialog>
    </div>
  );
}
