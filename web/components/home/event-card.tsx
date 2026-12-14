import Link from "next/link";
import { eventStatusLabel, type EventStatus } from "@/lib/events";
import { dateBlock, weekdayTime } from "./data";

type CardEvent = {
  slug: string;
  title: string;
  summary: string;
  startsAt?: string | null;
  status?: EventStatus | null;
  modality?: string | null;
  venue?: string | null;
  category?: string | null;
};

/** Upcoming-event card: date block + chip + weekday/time (no duplicate date), stretched link. */
export function EventCard({ event, className = "" }: { event: CardEvent; className?: string }) {
  const { slug, title, summary, startsAt, status, modality, venue, category } = event;
  const block = dateBlock(startsAt);
  const when = weekdayTime(startsAt);
  const flag = status && status !== "scheduled" ? eventStatusLabel[status] : null;
  const where = [modality, venue].filter(Boolean).join(" · ");
  return (
    <article className={`group relative flex h-full flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm focus-within:shadow-lg sm:p-6 motion-safe:transition motion-safe:duration-300 motion-safe:ease-out hover:shadow-lg motion-safe:hover:-translate-y-1 ${className}`}>
      <div className="flex items-start gap-4">
        <div className="flex w-16 shrink-0 flex-col items-center justify-center bg-drexel-navy py-2.5 text-white" aria-hidden="true">
          <span className="font-display text-xs font-semibold tracking-[0.18em] text-drexel-gold uppercase">{block?.month ?? "Date"}</span>
          <span className="font-display text-4xl leading-none font-bold">{block?.day ?? "TBA"}</span>
        </div>
        <div className="flex min-w-0 flex-col items-start gap-2 pt-0.5">
          <div className="flex flex-wrap gap-1.5">
            {category && (
              <span className="bg-sky-50 px-2 py-0.5 text-xs font-bold tracking-[0.12em] text-drexel-blue uppercase ring-1 ring-drexel-blue/15">{category}</span>
            )}
            {flag && <span className="bg-drexel-navy px-2 py-0.5 text-xs font-bold tracking-[0.12em] text-white uppercase">{flag}</span>}
          </div>
          {when && (
            <p className="text-sm font-semibold text-slate-700">
              <time dateTime={startsAt ?? undefined}>{when}</time>
              {block && <span className="sr-only">, {block.short}</span>}
            </p>
          )}
        </div>
      </div>
      <h3 className="mt-5 text-2xl leading-[1.1]">
        <Link href={`/events/${slug}/`} className="underline-grow pb-0.5 group-hover:text-drexel-blue after:absolute after:inset-0 after:content-['']">
          {title}
        </Link>
      </h3>
      {where && <p className="mt-2 text-sm text-slate-600">{where}</p>}
      <p className="mt-3 line-clamp-3 text-[1.0625rem] leading-relaxed text-slate-700">{summary}</p>
      <span aria-hidden="true" className="mt-auto inline-flex items-center gap-1 pt-5 font-display text-base font-bold tracking-wide text-drexel-blue uppercase">
        Details <span className="arrow-nudge">→</span>
      </span>
    </article>
  );
}
