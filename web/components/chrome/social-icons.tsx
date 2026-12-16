import type { ReactNode } from "react";

export type IconKind = "instagram" | "linkedin" | "facebook" | "youtube" | "x" | "tiktok" | "dragonlink" | "email" | "link";

/** Picks an icon from a social link's label or address. */
export function iconFor(label: string, href: string): IconKind {
  const t = `${label} ${href}`.toLowerCase();
  if (t.includes("instagram")) return "instagram";
  if (t.includes("linkedin")) return "linkedin";
  if (t.includes("facebook")) return "facebook";
  if (t.includes("youtube")) return "youtube";
  if (t.includes("tiktok")) return "tiktok";
  if (t.includes("x.com") || t.includes("twitter")) return "x";
  return "link";
}

const paths: Record<IconKind, ReactNode> = {
  instagram: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" /></>,
  linkedin: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M8 10v7M8 7v.01M12 17v-7m0 3.5a3 3 0 0 1 6 0V17" /></>,
  facebook: <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z" />,
  youtube: <><rect x="2.5" y="5" width="19" height="14" rx="4" /><path d="m10 9 5 3-5 3z" /></>,
  x: <path d="M4 4l16 16M20 4 4 20" />,
  tiktok: <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3a5 5 0 0 0 5 5" />,
  dragonlink: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
};

/** Line icon for a social network or contact method. Decorative: pair it with visible or screen-reader text. */
export function SocialSvg({ kind, className = "size-4" }: { kind: IconKind; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className}>
      {paths[kind]}
    </svg>
  );
}
