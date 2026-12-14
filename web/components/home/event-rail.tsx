"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { useNow } from "@/components/live/use-now";
import { isPastAt } from "@/lib/registration";

/**
 * Event list: below md a snap rail (85% cards, hidden scrollbar, prev/next + dots); md+ a grid.
 * The grid classes come from `gridClassName`.
 */
export function EventRail({
  children: all,
  label,
  gridClassName,
  times,
  limit = 3,
  builtAt,
  empty = null,
}: {
  children: ReactNode;
  label: string;
  gridClassName: string;
  /** Start/end of each child's event. Children whose event has ended (visitor's clock) are dropped. */
  times: { startsAt?: string | null; endsAt?: string | null }[];
  limit?: number;
  builtAt: number;
  empty?: ReactNode;
}) {
  const now = useNow(builtAt);
  const children = Children.toArray(all).filter((_, i) => !isPastAt(times[i] ?? {}, now)).slice(0, limit);
  const ref = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const count = children.length;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index ?? 0));
      },
      { root: el, threshold: 0.6 },
    );
    Array.from(el.children).forEach((c, i) => {
      (c as HTMLElement).dataset.index = String(i);
      io.observe(c);
    });
    return () => io.disconnect();
  }, [count]);

  const go = (i: number) => {
    const el = ref.current;
    const target = el?.children[Math.max(0, Math.min(count - 1, i))] as HTMLElement | undefined;
    if (!el || !target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: target.offsetLeft - el.offsetLeft - 20, behavior: reduce ? "auto" : "smooth" });
  };

  const btn =
    "inline-flex h-11 w-11 items-center justify-center border border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy disabled:opacity-40 disabled:hover:border-slate-300";

  if (!count) return <>{empty}</>;
  return (
    <div>
      <ul
        ref={ref}
        aria-label={label}
        className={`scrollbar-none -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pt-1 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8 md:mx-0 md:overflow-visible md:px-0 md:pb-0 ${gridClassName}`}
      >
        {children}
      </ul>
      {count > 1 && (
        <div className="mt-4 flex items-center justify-between md:hidden">
          <div className="flex gap-1" role="group" aria-label="Choose event">
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show event ${i + 1} of ${count}`}
                aria-current={active === i ? "true" : undefined}
                className="group/dot inline-flex h-11 w-7 items-center justify-center"
              >
                <span className={`block h-2 transition-all duration-300 ${active === i ? "w-6 bg-drexel-navy" : "w-2 bg-slate-300 group-hover/dot:bg-slate-500"}`} />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" className={btn} onClick={() => go(active - 1)} disabled={active === 0} aria-label="Previous event">←</button>
            <button type="button" className={btn} onClick={() => go(active + 1)} disabled={active === count - 1} aria-label="Next event">→</button>
          </div>
        </div>
      )}
    </div>
  );
}
