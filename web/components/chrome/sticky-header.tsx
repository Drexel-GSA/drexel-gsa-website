"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Sticky header that sets data-compact="true" once the page scrolls (no re-render per frame). */
export function StickyHeader({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const compact = window.scrollY > 48;
      el.dataset.compact = String(compact);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Publish the header's live height so other sticky bars can sit just below it.
    const root = document.documentElement;
    const ro = new ResizeObserver(() => root.style.setProperty("--header-h", `${el.offsetHeight}px`));
    ro.observe(el);
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <header
      ref={ref}
      data-compact="false"
      className="group sticky top-0 z-40 text-white data-[compact=true]:shadow-[0_4px_12px_rgba(0,0,0,0.35)] motion-safe:transition-shadow"
    >
      {children}
    </header>
  );
}
