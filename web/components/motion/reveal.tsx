"use client";

/**
 * <Reveal> — fade/slide children in once when scrolled into view.
 *
 *   import { Reveal } from "@/components/motion/reveal";
 *   <Reveal as="section" delay={120} className="...">...</Reveal>
 *
 * Props: `as` (tag, default "div"), `delay` (ms stagger, default 0), `className`, plus any
 * aria-/id props passed through. Content is fully visible in server HTML, without JS, and under
 * prefers-reduced-motion: the hidden state (`.reveal-armed`, globals.css) is only added by a ref
 * callback after mount, and its CSS only applies inside `prefers-reduced-motion: no-preference`.
 * One shared IntersectionObserver serves every instance.
 *
 * Other CSS utilities (globals.css): `hero-drift` (slow animated navy gradient, motion-safe),
 * `underline-grow` (gold underline grows on hover/focus or parent .group hover), `animate-fade-up`
 * (use as `motion-safe:animate-fade-up`).
 */
import { type ComponentPropsWithoutRef, type CSSProperties, type ElementType } from "react";

let observer: IntersectionObserver | null = null;
function getObserver() {
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("reveal-in");
            observer?.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
  }
  return observer;
}

function arm(node: HTMLElement | null) {
  if (!node || typeof IntersectionObserver === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // Skip things already on screen at mount so above-the-fold content never flickers.
  const rect = node.getBoundingClientRect();
  if (rect.top < window.innerHeight && rect.bottom > 0) return;
  node.classList.add("reveal-armed");
  const io = getObserver();
  io.observe(node);
  return () => io.unobserve(node);
}

type RevealProps<T extends ElementType> = {
  as?: T;
  delay?: number;
} & Omit<ComponentPropsWithoutRef<T>, "as">;

export function Reveal<T extends ElementType = "div">({ as, delay = 0, style, ...rest }: RevealProps<T>) {
  const Tag: ElementType = as ?? "div";
  const merged = delay ? ({ ...(style as CSSProperties), "--reveal-delay": `${delay}ms` } as CSSProperties) : style;
  return <Tag ref={arm} style={merged} {...rest} />;
}
