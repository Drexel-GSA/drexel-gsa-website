"use client";

import { calendar } from "@/lib/ics";

type Props = {
  title: string;
  slug: string;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  /** "dark" = outline on navy (default), "light" = outline on white. */
  variant?: "dark" | "light";
  className?: string;
};

export function AddToCalendar({ title, slug, startsAt, endsAt, location, description, url, variant = "dark", className = "" }: Props) {
  const download = () => {
    const start = Date.parse(startsAt);
    if (!Number.isFinite(start)) return;
    const parsedEnd = endsAt ? Date.parse(endsAt) : NaN;
    const ics = calendar([
      {
        uid: `${slug}@drexel-gsa`,
        start,
        end: Number.isFinite(parsedEnd) ? parsedEnd : null,
        title,
        location,
        description,
        url,
      },
    ]);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${slug}.ics`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  };

  return (
    <button
      type="button"
      onClick={download}
      className={`inline-flex min-h-12 items-center justify-center gap-2 border-2 px-5 font-display text-lg font-bold tracking-wide uppercase motion-safe:transition-colors motion-safe:duration-300 ${
        variant === "dark"
          ? "border-white/70 text-white hover:border-white hover:bg-white hover:text-drexel-navy"
          : "border-drexel-navy text-drexel-navy hover:bg-drexel-navy hover:text-white"
      } ${className}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" /><path d="M16 2v4M8 2v4M3 10h18M12 13v6M9 16h6" />
      </svg>
      Add to calendar
    </button>
  );
}

