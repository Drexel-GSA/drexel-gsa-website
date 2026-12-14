import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CmsImage, cmsGalleryUrls } from "@/components/cms-image";
import { EditorialBody } from "@/components/editorial";
import { AddToCalendar } from "@/components/event-detail/add-to-calendar";
import { CopyLink } from "@/components/event-detail/copy-link";
import { DateTile } from "@/components/event-detail/date-tile";
import { ArrowIcon, CalendarIcon, ClockIcon, FormatIcon, PinIcon, TicketIcon, UserIcon } from "@/components/event-detail/icons";
import { Reveal } from "@/components/motion/reveal";
import { RegisterButton, RegistrationChip, WhileUpcoming } from "@/components/live/live";
import { BUILT_AT } from "@/lib/build-time";
import { DEFAULT_OG_IMAGE, SITE_URL, previewImage } from "@/lib/seo";
import { PhotoLightbox, type LightboxPhoto } from "@/components/event-detail/photo-lightbox";
import { eventStatusLabel, expandOccurrences, featuredOccurrence, formatEasternDate, getPublishedEvents, isPastEvent, isSeries, type Event } from "@/lib/events";
import { publicUrl } from "@/lib/sanity";

type EventPageProps = { params: Promise<{ slug: string }> };

export const dynamic = "force-static";
export const dynamicParams = false;

export async function generateStaticParams() {
  const { docs } = await getPublishedEvents();
  const slugs = docs.flatMap((d) => [d.slug, ...(d.formerSlugs ?? [])]);

  // Static export requires one parameter. The build removes this reserved path.
  return slugs.length === 0 ? [{ slug: "_empty" }] : slugs.map((slug) => ({ slug }));
}

async function findEvent(params: EventPageProps["params"]) {
  const { slug } = await params;
  const { items: all, docs } = await getPublishedEvents();
  const doc = docs.find((d) => d.slug === slug);
  const movedTo = doc ? null : docs.find((d) => d.formerSlugs?.includes(slug));
  if (!doc && !movedTo) notFound();
  if (!doc) return { redirectTo: movedTo!, event: movedTo!, series: null, prev: null, next: null, more: [] as Event[] };
  const series = isSeries(doc) ? doc : null;
  const featured = series ? featuredOccurrence(series) : doc;
  // Other events: one entry per date, but this event's own dates are left out.
  const items = all.filter((e) => e.slug !== slug || (series && e.dateKey === featured.dateKey));
  const event = items.find((e) => e.slug === slug) ?? featured;
  // Neighbours by start date (undated events sort last).
  const time = (s?: string | null) => (s && Number.isFinite(Date.parse(s)) ? Date.parse(s) : Infinity);
  const sorted = [...items].sort((a, b) => time(a.startsAt) - time(b.startsAt) || a.title.localeCompare(b.title));
  const i = sorted.indexOf(event);
  const now = Date.parse(event.startsAt ?? "") || 0;
  // "More events": the next few upcoming events other than this one (falls back to nearest neighbours).
  const upcoming = sorted.filter((e) => e !== event && !isPastEvent(e));
  const more = (upcoming.length >= 3 ? upcoming : sorted.filter((e) => e !== event).sort((a, b) => Math.abs(time(a.startsAt) - now) - Math.abs(time(b.startsAt) - now))).slice(0, 3);
  return { redirectTo: null, event, series, prev: sorted[i - 1] ?? null, next: sorted[i + 1] ?? null, more };
}

function eventMetadata(event: Event): Metadata {
  const url = `/events/${event.slug}/`;
  const image = previewImage(event.image?.url, event.image?.alt) ?? DEFAULT_OG_IMAGE;
  const when = formatEasternDate(event.startsAt);
  const description = when && !isSeries(event) ? `${when}. ${event.summary}` : event.summary;
  return {
    title: event.title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", title: `${event.title} | Drexel GSA`, description, url, images: [image] },
    twitter: { card: "summary_large_image", title: event.title, description, images: [image.url] },
  };
}

const schemaStatus: Record<string, string> = {
  scheduled: "https://schema.org/EventScheduled",
  rescheduled: "https://schema.org/EventRescheduled",
  postponed: "https://schema.org/EventPostponed",
  canceled: "https://schema.org/EventCancelled",
};

/** schema.org Event data for search engines, only for dates whose details are complete. */
function eventJsonLd(event: Event, occurrences: Event[]) {
  const list = (occurrences.length ? occurrences : [event]).filter(
    (o) => o.startsAt && o.endsAt && (o.venue || o.onlineDetails) && !isPastEvent(o),
  );
  return list.map((o) => {
    const online = o.modality === "Virtual" ? "OnlineEventAttendanceMode" : o.modality === "Hybrid" ? "MixedEventAttendanceMode" : "OfflineEventAttendanceMode";
    const url = `${SITE_URL}/events/${o.slug}/${o.anchor ? `#${o.anchor}` : ""}`;
    const place = o.venue ? { "@type": "Place", name: o.venue, address: { "@type": "PostalAddress", addressLocality: "Philadelphia", addressRegion: "PA", addressCountry: "US" } } : null;
    const virtual = o.modality !== "In person" ? { "@type": "VirtualLocation", url: publicUrl(o.registrationUrl) ?? url } : null;
    const reg = publicUrl(o.registrationUrl);
    const free = /\bfree\b/i.test(o.cost ?? "");
    return {
      "@context": "https://schema.org",
      "@type": "Event",
      name: o.title,
      description: o.summary,
      startDate: o.startsAt,
      endDate: o.endsAt,
      eventStatus: schemaStatus[o.status ?? "scheduled"] ?? schemaStatus.scheduled,
      ...(o.previousStartsAt ? { previousStartDate: o.previousStartsAt } : {}),
      eventAttendanceMode: `https://schema.org/${online}`,
      location: [place, virtual].filter(Boolean),
      ...(o.image?.url ? { image: [o.image.url] } : {}),
      url,
      organizer: { "@type": "Organization", name: "Drexel Graduate Student Association", url: SITE_URL },
      ...(reg && free ? { offers: { "@type": "Offer", price: 0, priceCurrency: "USD", url: reg, availability: o.soldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock" } } : {}),
    };
  });
}

const eventHref = (e: Event) => (e.anchor ? `/events/${e.slug}/#${e.anchor}` : `/events/${e.slug}/`);

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { event, redirectTo } = await findEvent(params);
  return redirectTo
    ? { title: event.title, robots: { index: false }, alternates: { canonical: `/events/${redirectTo.slug}/` } }
    : eventMetadata(event);
}

const tz = "America/New_York";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: tz, ...o });
const fWeekdayLong = fmt({ weekday: "long" });
const fMonthShort = fmt({ month: "short" });
const fDay = fmt({ day: "numeric" });
const fYear = fmt({ year: "numeric" });
const fLongDate = fmt({ weekday: "long", month: "long", day: "numeric", year: "numeric" });
const fShortDate = fmt({ weekday: "short", month: "short", day: "numeric" });
const fTime = fmt({ hour: "numeric", minute: "2-digit" });
const fTimeZone = fmt({ hour: "numeric", minute: "2-digit", timeZoneName: "short" });

function parts(startsAt?: string | null, endsAt?: string | null) {
  const start = startsAt ? Date.parse(startsAt) : NaN;
  if (!Number.isFinite(start)) return null;
  const end = endsAt ? Date.parse(endsAt) : NaN;
  const hasEnd = Number.isFinite(end) && end > start;
  const sameDay = hasEnd && fLongDate.format(end) === fLongDate.format(start);
  const time = !hasEnd
    ? fTimeZone.format(start)
    : sameDay
      ? `${fTime.format(start)} – ${fTimeZone.format(end)}`
      : `${fTime.format(start)} – ${fShortDate.format(end)}, ${fTimeZone.format(end)}`;
  return {
    month: fMonthShort.format(start),
    day: fDay.format(start),
    year: fYear.format(start),
    weekday: fWeekdayLong.format(start),
    longDate: fLongDate.format(start),
    time,
    shortTime: hasEnd && sameDay ? `${fTime.format(start)} – ${fTime.format(end)}` : fTime.format(start),
  };
}

function Meta({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center border border-white/15 bg-white/5 text-drexel-gold">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-bold tracking-[0.18em] text-slate-300 uppercase">{label}</dt>
        <dd className="mt-0.5 leading-snug text-white">{children}</dd>
      </div>
    </div>
  );
}

function SideRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-3 first:pt-0">
      <span aria-hidden="true" className="mt-0.5 text-drexel-blue">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs font-bold tracking-[0.18em] text-slate-500 uppercase">{label}</dt>
        <dd className="mt-0.5 leading-snug text-slate-800">{children}</dd>
      </div>
    </div>
  );
}

const primaryBtn =
  "group inline-flex min-h-12 items-center justify-center gap-2 bg-drexel-gold px-6 font-display text-lg font-bold tracking-wide text-drexel-navy uppercase shadow-sm hover:bg-white hover:shadow-lg motion-safe:transition motion-safe:duration-300";
const nudge = "motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:translate-x-1";

export default async function EventPage({ params }: EventPageProps) {
  const { event, series, prev, next, more, redirectTo } = await findEvent(params);
  if (redirectTo) return <MovedPage to={`/events/${redirectTo.slug}/`} title={redirectTo.title} />;
  const dates = series ? expandOccurrences([series]) : [];
  const upcomingDates = dates.filter((d) => !isPastEvent(d));
  const href = publicUrl(event.registrationUrl);
  const past = isPastEvent(event);
  const status = past && (event.status === "scheduled" || event.status === "rescheduled")
    ? "Past event"
    : event.status && event.status !== "scheduled"
      ? eventStatusLabel[event.status]
      : null;
  const canceled = event.status === "canceled";
  const postponed = event.status === "postponed";
  const movedTs = event.previousStartsAt && (event.status === "rescheduled" || postponed) ? event.previousStartsAt : null;
  const off = canceled || (postponed && !movedTs);
  const statusTone = canceled ? "bg-red-700 text-white" : postponed ? "bg-amber-300 text-slate-900" : past ? "bg-slate-200 text-slate-800" : "bg-drexel-gold text-drexel-navy";
  const when = parts(event.startsAt, event.endsAt);
  const moved = movedTs ? parts(movedTs, null) : null;
  const tentative = Boolean(event.dateTentative) && !canceled && !past;
  const tentativeNote = tentative ? <span className="ml-1.5 whitespace-nowrap text-amber-300">(tentative)</span> : null;
  const where = event.venue ?? event.onlineDetails;
  const canCalendar = Boolean(event.startsAt && Number.isFinite(Date.parse(event.startsAt)) && !past && !off);
  const outlineBtn =
    "group inline-flex min-h-12 items-center justify-center gap-2 border-2 border-current px-6 font-display text-lg font-bold tracking-wide uppercase opacity-90 hover:opacity-100";
  const extra = [
    { label: "Organizer", value: event.department },
    { label: "Online access", value: event.venue ? event.onlineDetails : null },
    { label: "Eligibility", value: event.eligibility },
    { label: "Accessibility", value: event.accessibility },
    { label: "Registration opens", value: formatEasternDate(event.registrationOpensAt), timestamp: event.registrationOpensAt },
    { label: "Registration closes", value: formatEasternDate(event.registrationClosesAt), timestamp: event.registrationClosesAt },
  ].filter(({ value }) => Boolean(value));
  const toPhotos = (g: Event["gallery"]): LightboxPhoto[] =>
    (g ?? []).flatMap((photo) => {
      const urls = cmsGalleryUrls(photo, 600);
      return urls ? [urls] : [];
    });
  // A repeating event keeps photos per date (newest first); a single event has one gallery.
  const galleries = series
    ? [...dates].reverse().flatMap((d) => {
        const list = toPhotos(d.gallery);
        const p = parts(d.startsAt, d.endsAt);
        return list.length ? [{ id: `photos-${d.anchor}`, label: p?.longDate ?? "Photos", photos: list }] : [];
      })
    : [{ id: "photos", label: null as string | null, photos: toPhotos(event.gallery) }].filter((g) => g.photos.length);
  const photoCount = galleries.reduce((n, g) => n + g.photos.length, 0);
  const hero = event.image ? <CmsImage image={event.image} maxWidth={900} className="[&_img]:w-full" /> : null;
  const stickyBar = Boolean(href && !past && !off);

  const jsonLd = eventJsonLd(event, dates);
  return (
    <article className={stickyBar ? "pb-20 lg:pb-0" : undefined}>
      {jsonLd.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd.length === 1 ? jsonLd[0] : jsonLd).replace(/</g, "\\u003c") }} />
      )}
      <header className="relative isolate overflow-hidden bg-drexel-navy text-white">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(60rem_30rem_at_85%_20%,rgba(12,74,133,0.55),transparent)]" />
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-10 sm:px-8 md:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:items-center lg:gap-16 xl:grid-cols-[minmax(0,1fr)_28rem]">
          <div className="min-w-0 motion-safe:animate-fade-up">
            <nav aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-x-2 text-sm text-slate-300">
                <li><Link href="/" className="inline-flex min-h-11 items-center hover:text-drexel-gold hover:underline">Home</Link></li>
                <li aria-hidden="true">/</li>
                <li><Link href="/events/" className="inline-flex min-h-11 items-center hover:text-drexel-gold hover:underline">Events</Link></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page" className="max-w-[28ch] truncate text-slate-200">{event.title}</li>
              </ol>
            </nav>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {event.category && (
                <span className="border border-drexel-gold/60 px-2.5 py-1 text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">{event.category}</span>
              )}
              {series && (
                <a href="#all-dates" className="inline-flex items-center gap-1.5 border border-white/40 px-2.5 py-1 text-xs font-bold tracking-[0.18em] text-white uppercase hover:border-drexel-gold hover:text-drexel-gold">
                  {upcomingDates.length > 0 ? `${upcomingDates.length} upcoming ${upcomingDates.length === 1 ? "date" : "dates"}` : `${dates.length} dates`} <span aria-hidden="true">↓</span>
                </a>
              )}
              {tentative && (
                <span className="border border-amber-300 px-2.5 py-1 text-xs font-bold tracking-[0.18em] text-amber-300 uppercase">Tentative</span>
              )}
              {status && (
                <span className={`px-2.5 py-1 text-xs font-bold tracking-[0.18em] uppercase ${statusTone}`}>{status}</span>
              )}
            </div>
            <h1 className="mt-5 text-[clamp(2.5rem,5vw+1rem,4.75rem)] leading-[0.95] text-balance text-white">{event.title}</h1>
            {off && (
              <div role="status" className={`mt-6 flex max-w-prose gap-3 border-l-4 p-4 ${canceled ? "border-red-500 bg-red-950/40" : "border-amber-300 bg-amber-300/10"}`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" className={`mt-0.5 size-5 shrink-0 ${canceled ? "text-red-300" : "text-amber-300"}`} fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.01" /></svg>
                <p className="text-[1.0625rem] leading-relaxed text-white">
                  <strong className="font-semibold">{canceled ? "This event has been canceled." : "This event has been postponed."}</strong>{" "}
                  {canceled ? "It will not take place as planned. Check DragonLink or contact GSA for updates." : "The date below is no longer final. A new date will be posted here once it is set."}
                </p>
              </div>
            )}
            {moved && when && !past && (
              <div role="status" className="mt-6 flex max-w-prose gap-3 border-l-4 border-sky-300 bg-sky-300/10 p-4">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 size-5 shrink-0 text-sky-300" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" /></svg>
                <p className="text-[1.0625rem] leading-relaxed text-white">
                  <strong className="font-semibold">{postponed ? "This event was postponed to a new date." : "This event has a new date."}</strong>{" "}
                  It moved from <s className="decoration-2 opacity-75">{moved.longDate}</s> to {when.longDate}{tentative ? " (tentative)" : ""}.
                </p>
              </div>
            )}
            {event.summary && <p className="mt-5 max-w-prose text-[1.0625rem] leading-relaxed text-slate-200 sm:text-lg">{event.summary}</p>}

            <dl className="mt-8 grid gap-x-8 gap-y-5 border-t border-white/15 pt-6 sm:grid-cols-2">
              {when && (
                <Meta icon={<CalendarIcon />} label="Date">
                  {moved && (
                    <s className="block text-sm text-slate-300 decoration-2"><span className="sr-only">Originally </span>{moved.longDate}</s>
                  )}
                  <time dateTime={event.startsAt ?? undefined} className={off ? "line-through decoration-2 opacity-70" : undefined}>{moved && <span className="sr-only">New date: </span>}{when.longDate}</time>
                  {tentativeNote}
                </Meta>
              )}
              {when && <Meta icon={<ClockIcon />} label="Time">{moved && moved.shortTime !== when.shortTime.split(" – ")[0] && <s className="block text-sm text-slate-300 decoration-2">{moved.time}</s>}<span className={off ? "line-through decoration-2 opacity-70" : undefined}>{when.time}</span>{tentativeNote}</Meta>}
              {where && <Meta icon={<PinIcon />} label="Location">{where}</Meta>}
              {(event.modality || event.cost) && (
                <Meta icon={event.cost ? <TicketIcon /> : <FormatIcon />} label={event.cost && event.modality ? "Format · Cost" : event.cost ? "Cost" : "Format"}>
                  {[event.modality, event.cost].filter(Boolean).join(" · ")}
                </Meta>
              )}
            </dl>

            {(href || canCalendar) && (
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {href && (
                  <RegisterButton event={event} href={href} builtAt={BUILT_AT} className={primaryBtn} closedClassName={`${outlineBtn} text-white`} arrow={<ArrowIcon className={nudge} />} />
                )}
                {canCalendar && (
                  <WhileUpcoming startsAt={event.startsAt} endsAt={event.endsAt} builtAt={BUILT_AT}>
                    <AddToCalendar
                      title={event.title}
                      slug={event.slug}
                      startsAt={event.startsAt!}
                      endsAt={event.endsAt}
                      location={where}
                      description={event.summary}
                      url={href}
                    />
                  </WhileUpcoming>
                )}
              </div>
            )}
          </div>

          <div className={`motion-safe:animate-fade-up motion-safe:[animation-delay:150ms] ${hero ? "" : "hidden sm:block"}`}>
            {hero ? (
              <div className="relative">
                <div aria-hidden="true" className="absolute -top-3 -right-3 hidden h-full w-full border-2 border-drexel-gold/70 lg:block" />
                <div className="relative overflow-hidden border border-white/20 bg-white p-2 shadow-2xl shadow-black/30">{hero}</div>
              </div>
            ) : (
              <DateTile
                month={when?.month ?? null}
                day={when?.day ?? null}
                weekday={when?.weekday ?? null}
                year={when?.year ?? null}
                time={when?.shortTime ?? null}
                past={past}
                status={canceled ? "Canceled" : off ? "Postponed" : null}
                previous={moved && !past ? `${moved.month} ${moved.day}` : null}
                tentative={tentative}
              />
            )}
          </div>
        </div>
      </header>

      <div className="bg-canvas">
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-12 sm:px-8 md:py-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">About this event</p>
            <div className="mt-2 max-w-prose text-[1.0625rem] leading-relaxed text-slate-700">
              {event.body?.length ? <EditorialBody body={event.body} /> : <p className="mt-4">{event.summary}</p>}
            </div>
            {extra.length > 0 && (
              <dl className="mt-10 grid max-w-prose gap-x-8 gap-y-5 border-t border-slate-300 pt-6 sm:grid-cols-2">
                {extra.map(({ label, value, timestamp }) => (
                  <div key={label}>
                    <dt className="text-xs font-bold tracking-[0.18em] text-slate-500 uppercase">{label}</dt>
                    <dd className="mt-1 text-slate-800">{timestamp ? <time dateTime={timestamp}>{value}</time> : value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <aside aria-label="Event summary" className="lg:sticky lg:top-[calc(var(--header-h,0px)+1.5rem)] lg:self-start">
            <div className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm">
              <p className="font-display text-2xl font-bold text-drexel-navy uppercase">{canceled ? "Event canceled" : off ? "Event postponed" : past ? "Event recap" : "Plan to attend"}</p>
              <dl className="mt-4 divide-y divide-slate-200">
                {when && (
                  <SideRow icon={<CalendarIcon />} label="When">
                    {moved && <s className="block text-sm text-slate-500 decoration-2">{moved.longDate}</s>}
                    {when.weekday}, {when.month} {when.day}, {when.year}
                    {tentative && <span className="ml-1 text-amber-700">(tentative)</span>}
                    <span className="block text-slate-600">{when.time}</span>
                  </SideRow>
                )}
                {where && <SideRow icon={<PinIcon />} label="Where">{where}</SideRow>}
                {event.department && <SideRow icon={<UserIcon />} label="Hosted by">{event.department}</SideRow>}
              </dl>
              <div className="mt-5 grid gap-3">
                {href && <RegistrationChip event={event} builtAt={BUILT_AT} long className="self-start" />}
                {href && (
                  <RegisterButton event={event} href={href} builtAt={BUILT_AT} className={`${primaryBtn} hover:bg-drexel-navy hover:text-white`} closedClassName={`${outlineBtn} text-drexel-navy`} arrow={<ArrowIcon className={nudge} />} />
                )}
                {canCalendar && (
                  <WhileUpcoming startsAt={event.startsAt} endsAt={event.endsAt} builtAt={BUILT_AT}>
                  <AddToCalendar
                    title={event.title}
                    slug={event.slug}
                    startsAt={event.startsAt!}
                    endsAt={event.endsAt}
                    location={where}
                    description={event.summary}
                    url={href}
                    variant="light"
                  />
                  </WhileUpcoming>
                )}
              </div>
              <div className="mt-3 border-t border-slate-200 pt-2">
                <CopyLink />
              </div>
            </div>
          </aside>
        </div>

        {series && <AllDates dates={dates} featuredKey={event.dateKey ?? null} title={event.title} summary={event.summary} mainVenue={series.venue ?? null} />}

        {photoCount > 0 && (
          <Reveal as="section" aria-labelledby="photos-title" className="mx-auto w-full max-w-7xl px-5 pb-16 sm:px-8">
            <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">Gallery</p>
            <h2 id="photos-title" className="mt-2 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none">
              Photos <span className="text-slate-500">({photoCount})</span>
            </h2>
            {galleries.map((g) => (
              <div key={g.id} id={g.id} className="scroll-mt-[calc(var(--header-h,0px)+2rem)]">
                {g.label && (
                  <h3 className="mt-10 flex items-baseline gap-3 border-b border-slate-300 pb-2 text-2xl">
                    {g.label} <span className="font-sans text-sm font-normal text-slate-500 normal-case">{g.photos.length} photos</span>
                  </h3>
                )}
                <PhotoLightbox photos={g.photos} />
              </div>
            ))}
          </Reveal>
        )}
      </div>

      <div className="border-t border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 md:py-20">
          {(prev || next) && (
            <nav aria-label="Previous and next events">
              <ul className="grid gap-4 sm:grid-cols-2">
                {[
                  { item: prev, dir: "Previous event", right: false },
                  { item: next, dir: "Next event", right: true },
                ].map(({ item, dir, right }) =>
                  item ? (
                    <li key={dir} className={right ? "sm:col-start-2" : ""}>
                      <Link
                        href={eventHref(item)}
                        className={`group flex h-full flex-col gap-1 border border-slate-200 bg-canvas p-5 hover:border-drexel-navy hover:bg-white hover:shadow-lg motion-safe:transition motion-safe:duration-300 ${right ? "sm:items-end sm:text-right" : ""}`}
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">
                          {!right && <ArrowIcon className="rotate-180 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:-translate-x-1" />}
                          {dir}
                          {right && <ArrowIcon className={nudge} />}
                        </span>
                        <span className="font-display text-xl leading-tight font-bold text-balance text-drexel-navy uppercase">{item.title}</span>
                        {item.startsAt && <span className="text-sm text-slate-600">{formatEasternDate(item.startsAt)}</span>}
                      </Link>
                    </li>
                  ) : null,
                )}
              </ul>
            </nav>
          )}

          {more.length > 0 && (
            <section aria-labelledby="more-title" className="mt-16">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">Keep exploring</p>
                  <h2 id="more-title" className="mt-2 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none">More events</h2>
                </div>
                <Link href="/events/" className="group inline-flex min-h-11 items-center gap-2 font-semibold text-drexel-blue hover:text-drexel-navy">
                  <span className="underline decoration-1 underline-offset-4 group-hover:decoration-2">All events</span>
                  <ArrowIcon className={nudge} />
                </Link>
              </div>
              <ul className="mt-8 grid gap-5 md:grid-cols-3">
                {more.map((m, i) => {
                  const p = parts(m.startsAt, m.endsAt);
                  return (
                    <Reveal as="li" key={m.anchor ?? m.slug} delay={i * 90} className="group relative flex border border-slate-200 border-t-4 border-t-drexel-gold bg-white shadow-sm hover:shadow-lg motion-safe:transition motion-safe:duration-300 motion-safe:ease-out motion-safe:hover:-translate-y-1">
                      <div aria-hidden="true" className="flex w-20 shrink-0 flex-col items-center justify-center bg-drexel-navy text-white">
                        <span className="font-display text-sm tracking-[0.18em] text-drexel-gold uppercase">{p?.month ?? "TBA"}</span>
                        <span className="font-display text-4xl leading-none font-bold">{p?.day ?? "–"}</span>
                      </div>
                      <div className="min-w-0 flex-1 p-5">
                        {p && <p className="text-sm font-semibold text-slate-600">{p.weekday.slice(0, 3)} · {p.shortTime}</p>}
                        <h3 className="mt-1 text-2xl leading-[1.1] text-balance">
                          <Link href={eventHref(m)} className="line-clamp-2 after:absolute after:inset-0 after:content-[''] group-hover:text-drexel-blue">
                            {m.title}
                          </Link>
                        </h3>
                        {m.category && <p className="mt-3 inline-block border border-slate-300 px-2 py-0.5 text-xs font-bold tracking-[0.12em] text-slate-700 uppercase">{m.category}</p>}
                      </div>
                    </Reveal>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      {stickyBar && href && (
        <WhileUpcoming startsAt={event.startsAt} endsAt={event.endsAt} builtAt={BUILT_AT}>
        <div data-sticky-bar className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-drexel-navy/95 px-5 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.25)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div className="min-w-0 text-white">
              <p className="truncate font-display text-lg leading-tight font-bold uppercase">{event.title}</p>
              {when && <p className="truncate text-sm text-slate-300">{when.weekday.slice(0, 3)}, {when.month} {when.day} · {when.shortTime}</p>}
            </div>
            <RegisterButton event={event} href={href} builtAt={BUILT_AT} short className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 bg-drexel-gold px-4 font-display font-bold tracking-wide text-drexel-navy uppercase" closedClassName="inline-flex min-h-11 shrink-0 items-center gap-1.5 border-2 border-white/60 px-4 font-display font-bold tracking-wide text-white uppercase" arrow={<ArrowIcon className={nudge} />} />
          </div>
        </div>
        </WhileUpcoming>
      )}
    </article>
  );
}

/** Old web address of an event that was merged into a repeating event. */
function MovedPage({ to, title }: { to: string; title: string }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-24 sm:px-8">
      <meta httpEquiv="refresh" content={`0; url=${to}`} />
      <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">This page moved</p>
      <h1 className="mt-3 text-[clamp(2rem,3vw+1rem,3.5rem)] leading-none">{title}</h1>
      <p className="mt-4 text-[1.0625rem] text-slate-700">
        All dates are now on one page. <Link href={to} className="font-semibold text-drexel-blue underline">Go to {title}</Link>.
      </p>
    </div>
  );
}

function AllDates({ dates, featuredKey, title, summary, mainVenue }: { dates: Event[]; featuredKey: string | null; title: string; summary: string; mainVenue: string | null }) {
  const upcoming = dates.filter((d) => !isPastEvent(d));
  const past = dates.filter((d) => isPastEvent(d)).reverse();
  const groups = [
    { key: "upcoming", label: "Upcoming dates", items: upcoming },
    { key: "past", label: "Past dates", items: past },
  ].filter((g) => g.items.length);
  return (
    <section id="all-dates" aria-labelledby="all-dates-title" className="mx-auto w-full max-w-7xl scroll-mt-[calc(var(--header-h,0px)+1.5rem)] px-5 pb-16 sm:px-8">
      <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">Repeating event</p>
      <h2 id="all-dates-title" className="mt-2 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none">All dates</h2>
      {/* Opens the "earlier dates" list when a link points at a date inside it. */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "(function(){function o(){var h=location.hash.slice(1);if(!h)return;var t=document.getElementById(h);var d=t&&t.closest('details');if(d&&!d.open){d.open=true;t.scrollIntoView();}}o();addEventListener('hashchange',o);})();",
        }}
      />
      {groups.map((g) => (
        <div key={g.key} className="mt-8">
          <h3 className="flex items-baseline gap-3 text-2xl">
            {g.label} <span className="font-sans text-sm font-normal text-slate-500 normal-case">{g.items.length}</span>
          </h3>
          {(() => {
            const row = (d: Event) => <DateRow key={d.dateKey ?? d.anchor} d={d} featured={d.dateKey === featuredKey} title={title} summary={summary} otherVenue={d.venue && d.venue !== mainVenue ? d.venue : null} compact={g.key === "past"} />;
            const shown = g.key === "past" ? g.items.slice(0, 3) : g.items;
            const rest = g.key === "past" ? g.items.slice(3) : [];
            return (
              <>
                <ol className="mt-4 grid gap-3">{shown.map(row)}</ol>
                {rest.length > 0 && (
                  <details className="group/more mt-3">
                    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 border border-slate-300 bg-white px-4 font-semibold text-drexel-blue hover:border-drexel-blue [&::-webkit-details-marker]:hidden">
                      <span className="group-open/more:hidden">Show {rest.length} earlier {rest.length === 1 ? "date" : "dates"}</span>
                      <span className="hidden group-open/more:inline">Hide earlier dates</span>
                      <span aria-hidden="true" className="motion-safe:transition-transform group-open/more:rotate-180">▾</span>
                    </summary>
                    <ol className="mt-3 grid gap-3">{rest.map(row)}</ol>
                  </details>
                )}
              </>
            );
          })()}
        </div>
      ))}
    </section>
  );
}

function DateRow({ d, featured, title, summary, otherVenue, compact = false }: { d: Event; featured: boolean; title: string; summary: string; otherVenue: string | null; compact?: boolean }) {
  const p = parts(d.startsAt, d.endsAt);
  const past = isPastEvent(d);
  const canceled = d.status === "canceled";
  const postponed = d.status === "postponed";
  const moved = (d.status === "rescheduled" || postponed) && d.previousStartsAt ? parts(d.previousStartsAt, null) : null;
  const off = canceled || (postponed && !moved);
  const tentative = Boolean(d.dateTentative) && !canceled && !past;
  const href = publicUrl(d.registrationUrl);
  const label = d.status && d.status !== "scheduled" ? eventStatusLabel[d.status] : null;
  const tone = canceled ? "bg-red-700 text-white" : postponed ? "bg-amber-300 text-slate-900" : "bg-sky-700 text-white";
  const photos = d.gallery?.length ?? 0;
  return (
    <li
      id={d.anchor ?? undefined}
      className={`group/row relative grid scroll-mt-[calc(var(--header-h,0px)+1.5rem)] grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border border-l-4 bg-white shadow-sm sm:flex ${compact ? "p-3 sm:px-5 sm:py-3" : "p-4 sm:p-5"} target:ring-2 target:ring-drexel-blue target:ring-offset-2 motion-safe:target:animate-[results-in_600ms_ease-out] ${
        canceled ? "border-slate-200 border-l-red-600" : postponed ? "border-slate-200 border-l-amber-400" : past ? "border-slate-200 border-l-slate-300" : featured ? "border-slate-200 border-l-drexel-gold" : "border-slate-200 border-l-drexel-navy"
      }`}
    >
      <div aria-hidden="true" className={`flex w-14 shrink-0 flex-col items-center justify-center text-white sm:w-16 ${compact ? "py-1" : "py-2"} ${past || canceled ? "bg-slate-500" : "bg-drexel-navy"}`}>
        <span className="font-display text-xs font-semibold tracking-[0.18em] text-drexel-gold uppercase">{p?.month ?? "TBA"}</span>
        <span className={`font-display text-3xl leading-none font-bold ${off ? "line-through" : ""}`}>{p?.day ?? "–"}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {moved && <s className="text-sm text-slate-500 decoration-2"><span className="sr-only">Originally </span>{moved.longDate}</s>}
          <p className={`font-semibold text-slate-900 ${off ? "text-slate-500 line-through decoration-2" : ""}`}>
            {p ? <>{p.longDate}<span className="text-slate-400"> · </span><span className="whitespace-nowrap">{p.shortTime}</span></> : "Date to be announced"}
            {tentative && <span className="ml-1 font-normal text-amber-800">(tentative)</span>}
          </p>
          {featured && !past && !off && <span className="bg-drexel-gold px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] text-drexel-navy uppercase">Next up</span>}
          {tentative && <span className="border border-amber-500 bg-amber-50 px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] text-amber-900 uppercase">Tentative</span>}
          {label && <span className={`px-2 py-0.5 text-[0.7rem] font-bold tracking-[0.14em] uppercase ${past ? "bg-slate-200 text-slate-700" : tone}`}>{label}</span>}
          {href && <RegistrationChip event={d} builtAt={BUILT_AT} />}
        </div>
        {(otherVenue || d.note) && (
          <p className="mt-1 text-sm text-slate-600">
            {otherVenue && <><span className="font-semibold text-slate-800">Different location:</span> {otherVenue}</>}
            {otherVenue && d.note ? " · " : ""}
            {d.note && <span className="font-medium text-slate-800">{d.note}</span>}
          </p>
        )}
      </div>
      <div className="col-span-2 flex shrink-0 flex-wrap items-center gap-2 empty:hidden">
        {past && photos > 0 && (
          <a href={`#photos-${d.anchor}`} className="inline-flex min-h-11 items-center gap-1.5 border border-slate-300 px-4 text-sm font-semibold text-drexel-blue hover:border-drexel-blue">
            {photos} photos <span aria-hidden="true">↓</span>
          </a>
        )}
        {!past && !off && d.startsAt && (
          <WhileUpcoming startsAt={d.startsAt} endsAt={d.endsAt} builtAt={BUILT_AT}>
            <AddToCalendar title={title} slug={`${d.slug}-${d.anchor}`} startsAt={d.startsAt} endsAt={d.endsAt} location={d.venue} description={summary} url={href} variant="light" className="!min-h-11 !text-base" />
          </WhileUpcoming>
        )}
        {!past && href && (
          <RegisterButton event={d} href={href} builtAt={BUILT_AT} short className="group inline-flex min-h-11 items-center gap-1.5 bg-drexel-gold px-4 font-display font-bold tracking-wide text-drexel-navy uppercase hover:bg-drexel-navy hover:text-white" closedClassName="inline-flex min-h-11 items-center gap-1.5 border-2 border-slate-300 px-4 font-display font-bold tracking-wide text-slate-700 uppercase hover:border-drexel-navy" arrow={<ArrowIcon className={nudge} />} />
        )}
      </div>
    </li>
  );
}
