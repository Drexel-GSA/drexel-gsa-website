"use client";

import { hue } from "./look";

/** A symbol for the training, guessed from its title. Simple strokes on a 24-unit grid. */
const GLYPHS: [RegExp, string][] = [
  [/sorc|credit card|card/i, "M3 7h18v10H3z M3 10.5h18 M6.5 14h4"],
  [/financ|purchas|receipt|budget|fund|money|reimburs/i, "M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6 M9 16h3"],
  [/event|dragonlink|calendar|meeting|program/i, "M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2 M12 14h2 M8 17h2"],
  [/privacy|safety|security|policy|conduct|compliance/i, "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4"],
  [/web|publish|social|communicat|media|newsletter/i, "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18"],
  [/portal|getting around|welcome|orientation|start/i, "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8z"],
  [/team|lead|governance|board|senate|vote|election/i, "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20c0-3.2 2.7-5 6-5s6 1.8 6 5 M16.5 11a2.5 2.5 0 1 0 0-5 M21 19.5c0-2.3-1.4-3.8-3.6-4.3"],
];
const BOOK = "M4 5c3-1 5.5-1 8 1 2.5-2 5-2 8-1v14c-3-1-5.5-1-8 1-2.5-2-5-2-8-1z M12 6v14";

/** A small number from the slug, so each training's art is different but never changes. */
const seed = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export type CoverInfo = { slug: string; title: string; departments?: string | null; cover?: number | null };

/** The training's cover picture, or art drawn in its department's colors when it has none. */
export function Cover({ m, className = "", big = false }: { m: CoverInfo; className?: string; big?: boolean }) {
  if (m.cover) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- lesson file served by the portal
      <img src={`/api/portal/advanced/training/files/${m.cover}`} alt="" className={`object-cover ${className}`} />
    );
  }
  const dept = m.departments?.split(",")[0]?.trim() || null;
  const h = hue(dept);
  const deep = dept ? h.deep : "#07294d";
  const light = dept ? h.bright : "#2f6fb2";
  const n = seed(m.slug);
  const glyph = GLYPHS.find(([re]) => re.test(m.title))?.[1] ?? BOOK;
  const id = `g${n}`;
  const r = (k: number, lo: number, hi: number) => lo + ((n >> k) % 1000) / 1000 * (hi - lo);
  return (
    <svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={deep} />
          <stop offset="1" stopColor={light} />
        </linearGradient>
        <pattern id={`${id}d`} width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.4" fill="#fff" fillOpacity="0.18" />
        </pattern>
      </defs>
      <rect width="400" height="220" fill={`url(#${id})`} />
      <rect width="400" height="220" fill={`url(#${id}d)`} />
      <circle cx={r(1, 260, 360)} cy={r(5, -20, 60)} r={r(9, 70, 120)} fill="#fff" fillOpacity="0.08" />
      <circle cx={r(3, 20, 120)} cy={r(7, 170, 240)} r={r(11, 50, 90)} fill="none" stroke="#ffc517" strokeOpacity="0.55" strokeWidth="10" />
      <path d={`M-20 ${r(2, 150, 190)} L420 ${r(4, 60, 110)}`} stroke="#ffc517" strokeWidth="14" strokeOpacity="0.9" />
      <g transform="translate(200 110)">
        <circle r={big ? 58 : 54} fill="#fff" fillOpacity="0.96" />
        <g transform="translate(-30 -30) scale(2.5)" fill="none" stroke={deep} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d={glyph} />
        </g>
      </g>
    </svg>
  );
}
