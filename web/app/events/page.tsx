import type { Metadata } from "next";
import Link from "next/link";
import { getSiteContent } from "@/lib/content";
import { EventCalendar } from "@/components/event-calendar";
import { calendarStartMonth, eventStatusLabel, formatEasternDate, getPublishedEvents, splitEvents } from "@/lib/events";
import { publicUrl } from "@/lib/sanity";
import { officialLinks } from "@/lib/site";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Events" };

type Item = Awaited<ReturnType<typeof getPublishedEvents>>["items"][number];

function EventCard({ event, past }: { event: Item; past?: boolean }) {
  const { slug, title, summary, status, startsAt, modality, venue } = event;
  const start = formatEasternDate(startsAt);
  const flag = !past && status && status !== "scheduled" ? eventStatusLabel[status] : null;
  return (
    <li className={`border border-slate-200 bg-white p-5 shadow-sm ${past ? "" : "border-t-4 border-t-drexel-gold"}`}>
      <p className="text-sm font-semibold text-slate-700">
        {flag && <span className="mr-2 bg-drexel-navy px-2 py-0.5 font-display tracking-wide text-white uppercase">{flag}</span>}
        {start && <time dateTime={startsAt ?? undefined}>{start}</time>}
      </p>
      <h3 className="mt-2 text-2xl">
        <Link href={`/events/${slug}/`} className="hover:text-drexel-blue hover:underline">
          {title}
        </Link>
      </h3>
      {(venue || modality) && <p className="text-sm text-slate-600">{[modality, venue].filter(Boolean).join(" · ")}</p>}
      <p className="mt-2 text-slate-700">{summary}</p>
    </li>
  );
}

export default async function EventsPage() {
  const [{ source, items }, { settings }] = await Promise.all([getPublishedEvents(), getSiteContent()]);
  const dragonLink = publicUrl(settings?.dragonLinkUrl) ?? officialLinks.dragonLink;
  const { upcoming, past } = splitEvents(items);
  const calendarEvents = items.flatMap((e) => (e.startsAt ? [{ slug: e.slug, title: e.title, startsAt: e.startsAt }] : []));
  const startMonth = calendarStartMonth(items);

  return (
    <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <h1 className="text-5xl">Events</h1>
      {source === "sample" && (
        <p className="mt-4">This preview uses a sample event. Find current GSA events on DragonLink.</p>
      )}

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="order-2 lg:order-1">
          <h2 className="text-3xl">Upcoming</h2>
          {upcoming.length > 0 ? (
            <ul className="mt-5 grid gap-4 md:grid-cols-2">
              {upcoming.map((e) => <EventCard key={e.slug} event={e} />)}
            </ul>
          ) : (
            <p className="mt-4">
              No upcoming events are posted yet.{" "}
              <a href={dragonLink} className="font-semibold underline">Check DragonLink</a> for the latest.
            </p>
          )}
        </div>
        <aside className="order-1 lg:order-2 lg:sticky lg:top-6 lg:self-start">
          <EventCalendar events={calendarEvents} initialMonth={startMonth} />
        </aside>
      </div>

      {past.length > 0 && (
        <>
          <h2 className="mt-14 text-3xl">Past events</h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {past.map((e) => <EventCard key={e.slug} event={e} past />)}
          </ul>
        </>
      )}

      <a href={dragonLink} className="mt-8 inline-flex min-h-11 items-center font-semibold underline">
        View GSA on DragonLink
      </a>
    </section>
  );
}
