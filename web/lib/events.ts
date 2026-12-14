import type { PortableTextBlock } from "@portabletext/react";
import { cache } from "react";
import { getPublicSanityClient, imageProjection, type PublicImage } from "./sanity";

export type EventStatus = "scheduled" | "rescheduled" | "postponed" | "canceled";

type Event = {
  slug: string;
  title: string;
  summary: string;
  body?: PortableTextBlock[] | null;
  status?: EventStatus | null;
  previousStartsAt?: string | null;
  dateTentative?: boolean | null;
  category?: string | null;
  department?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  modality?: string | null;
  venue?: string | null;
  onlineDetails?: string | null;
  accessibility?: string | null;
  eligibility?: string | null;
  cost?: string | null;
  registrationUrl?: string | null;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
  image?: PublicImage | null;
  gallery?: (PublicImage & { _key: string })[] | null;
};

type Events = {
  source: "sample" | "sanity";
  items: Event[];
};

const sampleEvent: Event = {
  slug: "sample-event",
  title: "Sample event",
  summary: "This example shows what an event listing looks like during setup.",
};

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const publishedEventsQuery = `
  *[_type == "event" && defined(slug.current)] |
    order(defined(startsAt) desc, startsAt asc, title asc, _id asc){
      "slug": slug.current, title, summary, body, status, previousStartsAt, dateTentative, category, department, startsAt, endsAt, modality,
      venue, onlineDetails, accessibility, eligibility, cost, registrationUrl, registrationOpensAt,
      registrationClosesAt, image${imageProjection},
      "gallery": gallery[defined(asset)]{_key, alt, credit, "url": asset->url, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height}
    }
`;

const easternDateTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

export const eventStatusLabel: Record<EventStatus, string> = {
  scheduled: "Scheduled",
  rescheduled: "Rescheduled",
  postponed: "Postponed",
  canceled: "Canceled",
};

export function formatEasternDate(value?: string | null) {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? easternDateTime.format(timestamp) : null;
}

export const getPublishedEvents = cache(async (): Promise<Events> => {
  const client = getPublicSanityClient();

  if (!client) return { source: "sample", items: [sampleEvent] };

  const items = await client.fetch<Event[]>(publishedEventsQuery, {}, { cache: "no-store" });
  const seenSlugs = new Set<string>();

  for (const event of items) {
    if (!slugPattern.test(event.slug) || !event.title?.trim() || !event.summary?.trim()) {
      throw new Error(`The published Sanity event "${event.title ?? event.slug}" has missing or invalid fields.`);
    }
    if (seenSlugs.has(event.slug)) {
      throw new Error(`The published Sanity event slug "${event.slug}" is used more than once.`);
    }
    seenSlugs.add(event.slug);
  }

  return { source: "sanity", items };
});

/** Upcoming, non-canceled events as of build time. Undated (postponed) events stay listed. */
export function upcomingEvents<T extends Pick<Event, "status" | "startsAt" | "endsAt">>(items: T[], limit = 3) {
  const now = Date.now();
  return items
    .filter((e) => e.status !== "canceled")
    .filter((e) => !e.startsAt || Date.parse(e.endsAt ?? e.startsAt) >= now)
    .slice(0, limit);
}

/** Splits events into upcoming (soonest first) and past (most recent first) as of build time. */
export function splitEvents<T extends Pick<Event, "startsAt" | "endsAt">>(items: T[]) {
  const now = Date.now();
  const isPast = (e: T) => Boolean(e.startsAt) && Date.parse(e.endsAt ?? e.startsAt ?? "") < now;
  return {
    upcoming: items.filter((e) => !isPast(e)),
    past: items.filter(isPast).reverse(),
  };
}

/** True when an event has ended, as of build time. */
export function isPastEvent(e: Pick<Event, "startsAt" | "endsAt">) {
  return Boolean(e.startsAt) && Date.parse(e.endsAt ?? e.startsAt ?? "") < Date.now();
}

/** Month ("YYYY-MM", Eastern) the calendar opens on: the next upcoming event's month, or the current month. */
export function calendarStartMonth(items: Pick<Event, "startsAt" | "endsAt">[]) {
  const next = items.find((e) => e.startsAt && !isPastEvent(e));
  const when = next?.startsAt ? new Date(next.startsAt) : new Date();
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(when).slice(0, 7);
}
