"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export type Slide = { src: string; alt: string; title?: string; subtitle?: string; href?: string };

const INTERVAL = 6000;

function subscribeMotion(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Accessible slideshow: cross-fades, autoplays every 6 s (never with reduced motion),
 * pauses on hover/focus and with a visible Pause button, arrow keys and swipe to move.
 */
export function Slideshow({ slides, label, autoplay = true, className = "", fit = "cover" }: { slides: Slide[]; label: string; autoplay?: boolean; className?: string; fit?: "cover" | "contain" }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const reduce = useSyncExternalStore(subscribeMotion, reducedMotion, () => true);
  const rotationAction = useRef<boolean | null>(null);
  const touchX = useRef<number | null>(null);
  const count = slides.length;
  const playing = autoplay && !paused && !hovered && !reduce && count > 1;

  const go = useCallback((delta: number) => setIndex((i) => (i + delta + count) % count), [count]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => go(1), INTERVAL);
    return () => clearInterval(t);
  }, [playing, go]);

  if (!count) return null;
  const visibleIndex = Math.min(index, count - 1);
  const current = slides[visibleIndex];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className={`relative overflow-hidden bg-drexel-navy-dark text-white ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(e) => {
        // Once focus enters, rotation stays stopped until the visitor explicitly resumes.
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(true);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          setPaused(true);
          go(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) { setPaused(true); go(dx < 0 ? 1 : -1); }
        touchX.current = null;
      }}
    >
      <div role="status" aria-live={playing ? "off" : "polite"} className="sr-only">Slide {visibleIndex + 1} of {count}. {current.title || current.alt}</div>
      <div className="relative h-full w-full">
        {slides.map((s, i) => (
          // Only nearby slides load, the rest wait.
          <figure
            key={`${s.src}-${i}`}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={i !== visibleIndex}
            className={`absolute inset-0 m-0 motion-safe:transition-opacity motion-safe:duration-700 ${i === visibleIndex ? "opacity-100" : "pointer-events-none opacity-0"}`}
          >
            {Math.abs(i - visibleIndex) <= 1 || (visibleIndex === 0 && i === count - 1) || (visibleIndex === count - 1 && i === 0) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.src} alt={s.alt} className={`h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"} ${i === visibleIndex ? "motion-safe:animate-[ken-burns_9s_ease-out_forwards]" : ""}`} loading={i === visibleIndex ? "eager" : "lazy"} />
            ) : null}
          </figure>
        ))}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/80 to-transparent" />
      </div>

      {(current.title || current.subtitle) && (
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-end justify-between gap-4 p-5 sm:p-7">
          <div className="min-w-0 max-w-2xl">
            {current.subtitle && <p className="text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">{current.subtitle}</p>}
            {current.title &&
              (current.href ? (
                <Link href={current.href} className="font-display mt-1 block text-[clamp(1.5rem,2.5vw+0.5rem,2.5rem)] leading-tight font-bold text-white underline-offset-4 hover:underline">
                  {current.title}
                </Link>
              ) : (
                <p className="font-display mt-1 text-[clamp(1.5rem,2.5vw+0.5rem,2.5rem)] leading-tight font-bold">{current.title}</p>
              ))}
          </div>
        </div>
      )}

      {count > 1 && (
        <div className="absolute top-3 right-3 z-10 flex items-center gap-2 sm:top-4 sm:right-4">
          <span className="bg-black/50 px-2.5 py-1 text-xs font-semibold tabular-nums" aria-hidden="true">
            {visibleIndex + 1} / {count}
          </span>
          {autoplay && !reduce && (
            <button type="button" onPointerDown={() => { rotationAction.current = !paused; }} onPointerCancel={() => { rotationAction.current = null; }} onClick={() => {
              const next = rotationAction.current;
              rotationAction.current = null;
              setPaused((p) => next ?? !p);
            }} className="inline-flex size-11 items-center justify-center bg-black/50 hover:bg-drexel-gold hover:text-drexel-navy" aria-label={paused ? "Play slideshow" : "Pause slideshow"}>
              {paused ? (
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              ) : (
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
              )}
            </button>
          )}
          <button type="button" onClick={() => { setPaused(true); go(-1); }} className="inline-flex size-11 items-center justify-center bg-black/50 hover:bg-drexel-gold hover:text-drexel-navy" aria-label="Previous photo">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <button type="button" onClick={() => { setPaused(true); go(1); }} className="inline-flex size-11 items-center justify-center bg-black/50 hover:bg-drexel-gold hover:text-drexel-navy" aria-label="Next photo">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m9 18 6-6-6-6" /></svg>
          </button>
        </div>
      )}

      {count > 1 && count <= 15 && (
        <div className="absolute inset-x-0 bottom-2 z-10 flex justify-center gap-1.5 sm:hidden" aria-hidden="true">
          {slides.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full ${i === visibleIndex ? "w-5 bg-drexel-gold" : "w-1.5 bg-white/50"}`} />
          ))}
        </div>
      )}
      {playing && (
        <div aria-hidden="true" key={index} className="absolute inset-x-0 top-0 z-10 h-1 origin-left bg-drexel-gold motion-safe:animate-[slide-progress_6s_linear_forwards]" />
      )}
    </section>
  );
}
