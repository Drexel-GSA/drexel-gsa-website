import type { Metadata } from "next";
import { getSiteContent } from "@/lib/content";
import { EventsBrowser, type BrowserEvent } from "@/components/events/events-browser";
import { calendarStartMonth, eventStatusLabel, formatEasternDate, getPublishedEvents, isPastEvent } from "@/lib/events";

const easternDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
import { publicUrl } from "@/lib/sanity";
import { officialLinks } from "@/lib/site";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Events" };

export default async function EventsPage() {
  const [{ source, items }, { settings }] = await Promise.all([getPublishedEvents(), getSiteContent()]);
  const dragonLink = publicUrl(settings?.dragonLinkUrl) ?? officialLinks.dragonLink;
  const events: BrowserEvent[] = items.map((e) => {
    const t = e.startsAt ? Date.parse(e.startsAt) : NaN;
    return {
      slug: e.slug,
      title: e.title,
      summary: e.summary,
      when: formatEasternDate(e.startsAt),
      startsAt: e.startsAt ?? null,
      day: Number.isFinite(t) ? easternDay.format(t) : null,
      past: isPastEvent(e),
      statusLabel: e.status && e.status !== "scheduled" ? eventStatusLabel[e.status] : null,
      category: e.category ?? null,
      modality: e.modality ?? null,
      venue: e.venue ?? null,
      free: /\bfree\b/i.test(e.cost ?? ""),
    };
  });
  const startMonth = calendarStartMonth(items);

  return (
    <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <h1 className="text-5xl">Events</h1>
      {source === "sample" && (
        <p className="mt-4">This preview uses a sample event. Find current GSA events on DragonLink.</p>
      )}

      {events.length > 0 ? (
        <EventsBrowser events={events} initialMonth={startMonth} hasUpcoming={events.some((e) => !e.past)} />
      ) : (
        <p className="mt-6">
          No events are posted yet.{" "}
          <a href={dragonLink} className="font-semibold underline">Check DragonLink</a> for the latest.
        </p>
      )}

      <a href={dragonLink} className="mt-8 inline-flex min-h-11 items-center font-semibold underline">
        View GSA on DragonLink
      </a>
    </section>
  );
}
