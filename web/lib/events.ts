import type { PortableTextBlock } from "@portabletext/react";
import type { SeoFields } from "./content";
import { cache } from "react";
import { BUILT_AT } from "@/lib/build-time";
import { getPublicSanityClient, imageProjection, type PublicImage } from "./sanity";

export type EventStatus = "scheduled" | "rescheduled" | "postponed" | "canceled";

type GalleryPhoto = PublicImage & { _key: string };

/** One date of a repeating event (a "series"). Empty fields fall back to the event's own fields. */
export type EventDate = {
  _key: string;
  startsAt?: string | null;
  endsAt?: string | null;
  status?: EventStatus | null;
  previousStartsAt?: string | null;
  dateTentative?: boolean | null;
  venue?: string | null;
  note?: string | null;
  registrationUrl?: string | null;
  soldOut?: boolean | null;
  gallery?: GalleryPhoto[] | null;
};

export type Event = {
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
  soldOut?: boolean | null;
  image?: PublicImage | null;
  gallery?: GalleryPhoto[] | null;
  /** Repeating events only: every date of the series. */
  dates?: EventDate[] | null;
  formerSlugs?: string[] | null;
  /** Set on occurrences expanded from a series. */
  dateKey?: string | null;
  anchor?: string | null;
  note?: string | null;
  seriesSize?: number | null;
  seo?: SeoFields | null;
};

type Events = {
  source: "sample" | "sanity";
  /** One entry per date: single events as they are, series expanded into one entry per date. */
  items: Event[];
  /** One entry per published event document (series not expanded). */
  docs: Event[];
};

const sampleEvent: Event = {
  slug: "sample-event",
  title: "Sample event",
  summary: "This example shows what an event listing looks like during setup.",
};

const galleryProjection = `{_key, alt, credit, "url": asset->url, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height}`;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const publishedEventsQuery = `
  *[_type == "event" && defined(slug.current)] |
    order(defined(startsAt) desc, startsAt asc, title asc, _id asc){
      "slug": slug.current, title, summary, body, status, previousStartsAt, dateTentative, category, department, startsAt, endsAt, modality,
      venue, onlineDetails, accessibility, eligibility, cost, registrationUrl, registrationOpensAt,
      registrationClosesAt, soldOut, image${imageProjection}, formerSlugs,
      "seo": seo{title, description, noindex, "image": image{"url": asset->url}},
      "gallery": gallery[defined(asset)]${galleryProjection},
      "dates": dates[]{_key, startsAt, endsAt, status, previousStartsAt, dateTentative, venue, note, registrationUrl, soldOut,
        "gallery": gallery[defined(asset)]${galleryProjection}}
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

export const getPublishedEvents = cache(() => loadPublishedEvents("page"));

/**
 * The same events for static route handlers (such as /events.ics). A route handler in a static export
 * may not make an uncached request, so this one is cached under a key unique to this build: a later
 * build never reuses it, even when the build cache keeps old fetches.
 */
export const getPublishedEventsForRoute = cache(() => loadPublishedEvents("route"));

async function loadPublishedEvents(caller: "page" | "route"): Promise<Events> {
  const client = getPublicSanityClient();

  if (!client) return { source: "sample", items: [sampleEvent], docs: [sampleEvent] };

  const docs = caller === "page"
    ? await client.fetch<Event[]>(publishedEventsQuery, {}, { cache: "no-store" })
    : await client.fetch<Event[]>(publishedEventsQuery, { build: BUILT_AT }, { cache: "force-cache" });
  const seenSlugs = new Set<string>();

  for (const event of docs) {
    if (!slugPattern.test(event.slug) || !event.title?.trim() || !event.summary?.trim()) {
      throw new Error(`The published Sanity event "${event.title ?? event.slug}" has missing or invalid fields.`);
    }
    if (seenSlugs.has(event.slug)) {
      throw new Error(`The published Sanity event slug "${event.slug}" is used more than once.`);
    }
    seenSlugs.add(event.slug);
  }
  for (const event of docs) {
    for (const old of event.formerSlugs ?? []) {
      if (seenSlugs.has(old) || !slugPattern.test(old)) throw new Error(`Old web address "${old}" on "${event.title}" is invalid or already in use.`);
      seenSlugs.add(old);
    }
  }

  return { source: "sanity", items: expandOccurrences(docs), docs };
}

/** Eastern calendar day "YYYY-MM-DD" for an instant. */
export function easternDay(value?: string | null) {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(t) : null;
}

export function isSeries(e: Pick<Event, "dates">) {
  return (e.dates?.length ?? 0) > 0;
}

/** Turns one series date into a full event, using the event's own fields where the date leaves them empty. */
export function occurrenceOf(series: Event, d: EventDate): Event {
  const day = easternDay(d.startsAt);
  return {
    ...series,
    dates: null,
    startsAt: d.startsAt ?? null,
    endsAt: d.endsAt ?? null,
    status: d.status ?? "scheduled",
    previousStartsAt: d.previousStartsAt ?? null,
    dateTentative: d.dateTentative ?? false,
    venue: d.venue?.trim() || series.venue,
    registrationUrl: d.registrationUrl ?? series.registrationUrl,
    soldOut: d.soldOut ?? false,
    gallery: d.gallery ?? [],
    note: d.note ?? null,
    dateKey: d._key,
    anchor: day ? `date-${day}` : `date-${d._key}`,
    seriesSize: series.dates?.length ?? 0,
  };
}

/** Series expanded into one entry per date, then everything sorted by start (undated last). */
export function expandOccurrences(docs: Event[]) {
  const out = docs.flatMap((e) => (isSeries(e) ? e.dates!.map((d) => occurrenceOf(e, d)) : [e]));
  const t = (s?: string | null) => (s && Number.isFinite(Date.parse(s)) ? Date.parse(s) : Infinity);
  return out.sort((a, b) => t(a.startsAt) - t(b.startsAt) || a.title.localeCompare(b.title));
}

/** The date a series page should feature: the next upcoming non-canceled date, else the most recent one. */
export function featuredOccurrence(series: Event) {
  const all = expandOccurrences([series]);
  return all.find((o) => o.status !== "canceled" && !isPastEvent(o)) ?? all.find((o) => !isPastEvent(o)) ?? all.filter((o) => isPastEvent(o)).at(-1) ?? all[0];
}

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


