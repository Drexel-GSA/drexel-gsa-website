"use client";

import { useState, type ReactNode } from "react";

/** Wraps the moving film strips with a visible pause/play control (moving content needs one). */
export function FilmMotion({ children, place = "right-2 bottom-2" }: { children: ReactNode; place?: string }) {
  const [paused, setPaused] = useState(false);
  return (
    <div className="group/film relative" data-paused={paused || undefined}>
      {children}
      <button type="button" onClick={() => setPaused(!paused)} aria-pressed={paused}
        className={`absolute ${place} z-10 inline-flex min-h-9 items-center gap-2 rounded-full bg-black/55 px-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/75 focus-visible:outline-3 focus-visible:outline-drexel-gold motion-reduce:hidden`}>
        <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 fill-current">{paused ? <path d="M3 1.5v9l7.5-4.5z" /> : <path d="M2.5 1.5h2.5v9H2.5zm4.5 0h2.5v9H7z" />}</svg>
        {paused ? "Play" : "Pause"}<span className="sr-only"> the photo film strips</span>
      </button>
    </div>
  );
}
