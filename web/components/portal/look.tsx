/** Colors and small marks that stand for people and departments across the portal. Gold is kept for "now" and "needs you". */
import type { CSSProperties } from "react";
type Hue = { bright: string; deep: string; tint: string };
const HUES: Record<string, Hue> = {
  Executive: { bright: "#c9dcf2", deep: "#07294d", tint: "#e2ebf5" },
  "Academic Affairs": { bright: "#6cc4ff", deep: "#075b93", tint: "#d9effd" },
  "Student Life": { bright: "#ff917a", deep: "#a5341d", tint: "#ffe3dc" },
  "Student Governance": { bright: "#bda8ff", deep: "#5636b3", tint: "#e9e3ff" },
  Finance: { bright: "#5fdaa6", deep: "#0b6847", tint: "#d5f5e6" },
  Communications: { bright: "#ff9bd0", deep: "#99226a", tint: "#ffe0f0" },
};
const OTHER: Hue = { bright: "#ffffff", deep: "#3c4d61", tint: "#e8ecf1" };
export const hue = (department: string | null | undefined): Hue => (department && HUES[department]) || OTHER;

export const initials = (name: string) => {
  const words = name.replace(/\(.*?\)/g, "").trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words.at(-1)![0] : "")).toUpperCase();
};

/** A headshot, or initials in the person's department color. With `done`, a ring around them shows progress from 0 to 1. */
export function Avatar({ name, department, done, photo, size = 40 }: { photo?: string | null; name: string; department: string | null | undefined; done?: number; size?: number }) {
  const c = hue(department);
  return (
    <span aria-hidden="true" title={name} className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      {done !== undefined && <Ring value={done} size={size} width={3} className="absolute inset-0 text-drexel-blue" />}
      <span className="grid place-items-center rounded-full font-bold" style={{ background: c.tint, color: c.deep, width: done === undefined ? size : size - 10, height: done === undefined ? size : size - 10, fontSize: size * 0.32 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private photo served by the portal, not a site asset */}
        {photo ? <img src={photo} alt="" className="size-full rounded-full object-cover object-[50%_20%]" /> : initials(name)}
      </span>
    </span>
  );
}

export function Ring({ value, size, width, className = "" }: { value: number; size: number; width: number; className?: string }) {
  const r = (size - width) / 2;
  const length = 2 * Math.PI * r;
  return (
    <svg aria-hidden="true" width={size} height={size} className={`-rotate-90 ${className}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.16} strokeWidth={width} />
      {value > 0 && <circle className="portal-ring" cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - value)} style={{ "--ring": length } as CSSProperties} />}
    </svg>
  );
}

