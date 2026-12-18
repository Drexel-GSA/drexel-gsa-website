import type { Metadata } from "next";
import { BUILT_AT } from "@/lib/build-time";
import { DEFAULT_OG_IMAGE, SITE_URL } from "@/lib/seo";
import { getSiteContent } from "@/lib/content";
import { EventsBrowser, type BrowserEvent } from "@/components/events/events-browser";
import { calendarStartMonth, eventStatusLabel, formatEasternDate, getPublishedEvents, isPastEvent } from "@/lib/events";

import { publicUrl } from "@/lib/sanity";
import { officialLinks } from "@/lib/site";

const easternDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
const easternWeekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" });
const easternTime = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

export const dynamic = "force-static";
const eventsDescription = "Socials, workshops, advocacy meetings and trips for Drexel graduate and professional students.";
export const metadata: Metadata = {
  title: "Events",
  description: eventsDescription,
  alternates: { canonical: "/events/" },
  openGraph: { title: "Events | Drexel GSA", description: eventsDescription, url: "/events/", images: [DEFAULT_OG_IMAGE] },
};

export default async function EventsPage() {
  const [{ source, items }, { settings }] = await Promise.all([getPublishedEvents(), getSiteContent()]);
  const dragonLink = publicUrl(settings?.dragonLinkUrl) ?? officialLinks.dragonLink;
  const events: BrowserEvent[] = items.map((e) => {
    const t = e.startsAt ? Date.parse(e.startsAt) : NaN;
    return {
      slug: e.slug,
      id: e.anchor ? `${e.slug}#${e.anchor}` : e.slug,
      href: e.anchor ? `/events/${e.slug}/#${e.anchor}` : `/events/${e.slug}/`,
      seriesSize: e.seriesSize ?? 0,
      title: e.title,
      summary: e.summary,
      when: formatEasternDate(e.startsAt),
      weekdayTime: Number.isFinite(t) ? `${easternWeekday.format(t)} · ${easternTime.format(t)}` : null,
      startsAt: e.startsAt ?? null,
      previous: (e.status === "rescheduled" || e.status === "postponed") && e.previousStartsAt && Number.isFinite(Date.parse(e.previousStartsAt))
        ? `${easternWeekday.format(Date.parse(e.previousStartsAt))} · ${new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(Date.parse(e.previousStartsAt))}`
        : null,
      tentative: Boolean(e.dateTentative) && e.status !== "canceled",
      day: Number.isFinite(t) ? easternDay.format(t) : null,
      past: isPastEvent(e),
      endsAt: e.endsAt ?? null,
      status: e.status ?? null,
      previousStartsAt: e.previousStartsAt ?? null,
      registrationUrl: e.registrationUrl ?? null,
      registrationOpensAt: e.registrationOpensAt ?? null,
      registrationClosesAt: e.registrationClosesAt ?? null,
      soldOut: e.soldOut ?? false,
      statusLabel: e.status && e.status !== "scheduled" ? eventStatusLabel[e.status] : null,
      category: e.category ?? null,
      modality: e.modality ?? null,
      venue: e.venue ?? null,
      free: /\bfree\b/i.test(e.cost ?? ""),
    };
  });
  const startMonth = calendarStartMonth(items);

  return (
    <>
      <header className="relative isolate overflow-hidden bg-drexel-navy text-white">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(50rem_24rem_at_90%_0%,rgba(12,74,133,0.6),transparent)]" />
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-12 sm:px-8 md:flex-row md:items-end md:justify-between md:py-16">
          <div className="motion-safe:animate-fade-up">
            <p className="text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">Graduate Student Association</p>
            <h1 className="mt-3 text-[clamp(2.5rem,5vw+1rem,4.75rem)] leading-[0.95] text-white">Events</h1>
            <p className="mt-4 max-w-prose text-[1.0625rem] leading-relaxed text-slate-200">
              Socials, workshops, advocacy meetings and trips for Drexel graduate and professional students.
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-3 md:items-end">
            <a
              href={dragonLink}
              className="group inline-flex min-h-12 shrink-0 items-center gap-2 border-2 border-white/70 px-5 font-display text-lg font-bold tracking-wide text-white uppercase hover:border-white hover:bg-white hover:text-drexel-navy motion-safe:transition-colors motion-safe:duration-300"
            >
              GSA on DragonLink
              <span aria-hidden="true" className="motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:translate-x-1">→</span>
            </a>
            <a
              href={`${SITE_URL.replace(/^https?:/, "webcal:")}/events.ics`}
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-200 underline-offset-4 hover:text-drexel-gold hover:underline"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="4" width="18" height="18" /><path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
              Subscribe to the GSA calendar
            </a>
            <a href="/events.ics" className="-mt-2 text-xs text-slate-300 underline-offset-4 hover:text-drexel-gold hover:underline">
              or download the .ics file
            </a>
          </div>
        </div>
      </header>
      <section aria-label="Event listings" className="mx-auto w-full max-w-7xl px-5 pb-16 sm:px-8 md:pb-24">
        {source === "sample" && (
          <p className="mt-6">This preview uses a sample event. Find current GSA events on DragonLink.</p>
        )}
        {events.length > 0 ? (
          <EventsBrowser events={events} initialMonth={startMonth} builtAt={BUILT_AT} />
        ) : (
          <p className="mt-8">
            No events are posted yet.{" "}
            <a href={dragonLink} className="font-semibold text-drexel-blue underline">Check DragonLink</a> for the latest.
          </p>
        )}
      </section>
    </>
  );
}

