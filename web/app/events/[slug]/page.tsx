import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CmsImage, cmsGalleryUrls } from "@/components/cms-image";
import { EditorialBody } from "@/components/editorial";
import { AddToCalendar } from "@/components/event-detail/add-to-calendar";
import { CalendarIcon, FormatIcon, PinIcon, TicketIcon } from "@/components/event-detail/icons";
import { PhotoLightbox, type LightboxPhoto } from "@/components/event-detail/photo-lightbox";
import { eventStatusLabel, formatEasternDate, getPublishedEvents, isPastEvent } from "@/lib/events";
import { publicUrl } from "@/lib/sanity";

type EventPageProps = { params: Promise<{ slug: string }> };

export const dynamic = "force-static";
export const dynamicParams = false;

export async function generateStaticParams() {
  const { items } = await getPublishedEvents();

  // Static export requires one parameter. The build removes this reserved path.
  return items.length === 0 ? [{ slug: "_empty" }] : items.map(({ slug }) => ({ slug }));
}

async function findEvent(params: EventPageProps["params"]) {
  const { slug } = await params;
  const { items } = await getPublishedEvents();
  const event = items.find((item) => item.slug === slug);
  if (!event) notFound();
  // Neighbours by start date (undated events sort last).
  const time = (s?: string | null) => (s && Number.isFinite(Date.parse(s)) ? Date.parse(s) : Infinity);
  const sorted = [...items].sort((a, b) => time(a.startsAt) - time(b.startsAt) || a.title.localeCompare(b.title));
  const i = sorted.indexOf(event);
  return { event, prev: sorted[i - 1] ?? null, next: sorted[i + 1] ?? null };
}

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { event } = await findEvent(params);
  return { title: event.title, description: event.summary };
}

const easternDay = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});
const easternTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "2-digit",
});
const easternTimeZone = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

function dateRange(startsAt?: string | null, endsAt?: string | null) {
  const start = startsAt ? Date.parse(startsAt) : NaN;
  if (!Number.isFinite(start)) return null;
  const end = endsAt ? Date.parse(endsAt) : NaN;
  const day = easternDay.format(start);
  if (!Number.isFinite(end) || end <= start) return `${day} · ${easternTimeZone.format(start)}`;
  if (easternDay.format(end) === day) return `${day} · ${easternTime.format(start)} – ${easternTimeZone.format(end)}`;
  return `${day}, ${easternTime.format(start)} – ${easternDay.format(end)}, ${easternTimeZone.format(end)}`;
}

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 text-drexel-gold">{icon}</span>
      <span>
        <span className="sr-only">{label}: </span>
        {children}
      </span>
    </li>
  );
}

export default async function EventPage({ params }: EventPageProps) {
  const { event, prev, next } = await findEvent(params);
  const href = publicUrl(event.registrationUrl);
  const details = [
    { label: "Starts", value: formatEasternDate(event.startsAt), timestamp: event.startsAt },
    { label: "Ends", value: formatEasternDate(event.endsAt), timestamp: event.endsAt },
    { label: "Event format", value: event.modality },
    { label: "Venue", value: event.venue },
    { label: "Online access", value: event.onlineDetails },
    { label: "Organizer", value: event.department },
    { label: "Category", value: event.category },
    { label: "Eligibility", value: event.eligibility },
    { label: "Cost", value: event.cost },
    { label: "Accessibility", value: event.accessibility },
    { label: "Registration opens", value: formatEasternDate(event.registrationOpensAt), timestamp: event.registrationOpensAt },
    { label: "Registration closes", value: formatEasternDate(event.registrationClosesAt), timestamp: event.registrationClosesAt },
  ].filter(({ value }) => Boolean(value));
  const past = isPastEvent(event);
  const status = past && (event.status === "scheduled" || event.status === "rescheduled")
    ? "Past event"
    : event.status && eventStatusLabel[event.status];
  const when = dateRange(event.startsAt, event.endsAt);
  const photos: LightboxPhoto[] = (event.gallery ?? []).flatMap((photo) => {
    const urls = cmsGalleryUrls(photo, 600);
    return urls ? [urls] : [];
  });

  return (
    <article>
      <header className="bg-drexel-navy text-white">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-x-2 text-sm text-slate-200">
              <li><Link href="/" className="inline-flex min-h-11 items-center underline hover:text-drexel-gold">Home</Link></li>
              <li aria-hidden="true">/</li>
              <li><Link href="/events/" className="inline-flex min-h-11 items-center underline hover:text-drexel-gold">Events</Link></li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="max-w-[40ch] truncate">{event.title}</li>
            </ol>
          </nav>
          {status && (
            <p className="mt-3">
              <span className={`px-2 py-1 font-display text-sm font-bold tracking-wide uppercase ${past ? "bg-slate-200 text-slate-700" : "bg-drexel-gold text-drexel-navy"}`}>{status}</span>
            </p>
          )}
          <h1 className="mt-4 max-w-4xl border-l-4 border-drexel-gold pl-4 text-4xl text-white sm:text-6xl">{event.title}</h1>
          <ul className="mt-6 grid max-w-4xl gap-3 sm:grid-cols-2">
            {when && (
              <Fact icon={<CalendarIcon />} label="When">
                <time dateTime={event.startsAt ?? undefined}>{when}</time>
              </Fact>
            )}
            {event.venue && <Fact icon={<PinIcon />} label="Venue">{event.venue}</Fact>}
            {event.modality && <Fact icon={<FormatIcon />} label="Format">{event.modality}</Fact>}
            {event.cost && <Fact icon={<TicketIcon />} label="Cost">{event.cost}</Fact>}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            {href && (
              <a
                href={href}
                className="inline-flex min-h-11 items-center bg-drexel-gold px-5 font-display text-lg font-bold tracking-wide text-drexel-navy uppercase shadow-sm hover:bg-white motion-safe:transition-colors"
              >
                {past ? "View on DragonLink" : "Register on DragonLink"}
              </a>
            )}
            {event.startsAt && Number.isFinite(Date.parse(event.startsAt)) && (
              <AddToCalendar
                title={event.title}
                slug={event.slug}
                startsAt={event.startsAt}
                endsAt={event.endsAt}
                location={event.venue ?? event.onlineDetails}
                description={event.summary}
                url={href}
              />
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <p className="max-w-2xl text-lg leading-relaxed">{event.summary}</p>
        <EditorialBody body={event.body} />
        {details.length > 0 && (
          <dl className="mt-8 grid max-w-3xl gap-5 border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm sm:grid-cols-2">
            {details.map(({ label, value, timestamp }) => (
              <div key={label}>
                <dt className="font-display text-sm font-bold tracking-wide text-slate-600 uppercase">{label}</dt>
                <dd className="mt-1">{timestamp ? <time dateTime={timestamp}>{value}</time> : value}</dd>
              </div>
            ))}
          </dl>
        )}
        <CmsImage image={event.image} maxWidth={960} className="mt-8 max-w-2xl" />
        {photos.length > 0 && (
          <section aria-labelledby="photos-title" className="mt-12">
            <h2 id="photos-title" className="text-3xl">
              Photos <span className="text-xl text-slate-500">({photos.length})</span>
            </h2>
            <PhotoLightbox photos={photos} />
          </section>
        )}

        <nav aria-label="More events" className="mt-16 border-t border-slate-300 pt-8">
          <ul className="grid gap-4 sm:grid-cols-2">
            {[
              { item: prev, dir: "Previous event", align: "" },
              { item: next, dir: "Next event", align: "sm:col-start-2 sm:text-right" },
            ].map(({ item, dir, align }) =>
              item ? (
                <li key={dir} className={align}>
                  <Link
                    href={`/events/${item.slug}/`}
                    className="block h-full border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-4 shadow-sm hover:shadow-md motion-safe:transition-shadow"
                  >
                    <span className="block font-display text-sm font-bold tracking-wide text-slate-600 uppercase">
                      {dir === "Previous event" ? "← " : ""}{dir}{dir === "Next event" ? " →" : ""}
                    </span>
                    <span className="mt-1 block font-semibold text-drexel-navy underline">{item.title}</span>
                    {item.startsAt && <span className="mt-1 block text-sm text-slate-600">{formatEasternDate(item.startsAt)}</span>}
                  </Link>
                </li>
              ) : null,
            )}
          </ul>
          <Link href="/events/" className="mt-6 inline-flex min-h-11 items-center font-semibold text-drexel-navy underline">
            More events
          </Link>
        </nav>
      </div>
    </article>
  );
}
