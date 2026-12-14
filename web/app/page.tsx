import Link from "next/link";
import { EditorialLinks } from "@/components/editorial";
import { getSiteContent } from "@/lib/content";
import { eventStatusLabel, formatEasternDate, getPublishedEvents, upcomingEvents } from "@/lib/events";
import { publicUrl } from "@/lib/sanity";
import { officialLinks } from "@/lib/site";

export const dynamic = "force-static";

const quickLinks = [
  {
    href: "/resources/",
    title: "Campus resources",
    text: "Lounge, writing support, career services, wellness and more.",
  },
  {
    href: "/organizations/",
    title: "Student organizations",
    text: "Find graduate groups that match your field or interests.",
  },
  {
    href: "/get-involved/",
    title: "Get involved",
    text: "Volunteer, propose a collaboration, or share feedback.",
  },
];

export default async function Home() {
  const [{ source, items }, { newsletter, settings }] = await Promise.all([
    getPublishedEvents(),
    getSiteContent(),
  ]);
  const announcement = settings?.featuredAnnouncement;
  const dragonLink = publicUrl(settings?.dragonLinkUrl) ?? officialLinks.dragonLink;

  // Phase 4 adds a live clock refresh after the page loads.
  const upcoming = upcomingEvents(items);

  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pt-6 sm:px-8 sm:pt-12">
        <div className="border-l-8 border-drexel-gold bg-drexel-navy px-6 py-10 text-white shadow-md sm:px-12 sm:py-14">
          <h1 className="max-w-3xl text-5xl text-white sm:text-7xl">
            <span className="sr-only">Drexel Graduate Student Association: </span>
            Your graduate community at Drexel
          </h1>
          <p className="mt-5 max-w-xl font-serif text-xl leading-relaxed text-slate-100 italic">
            Find graduate student events, explore campus resources, and connect with the Drexel community.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/events/"
              className="inline-flex min-h-12 items-center justify-center bg-drexel-gold px-6 font-display text-lg font-bold tracking-wide text-drexel-navy uppercase hover:bg-white focus-visible:outline-white"
            >
              Explore events
            </Link>
            <Link
              href="/resources/"
              className="inline-flex min-h-12 items-center justify-center border-2 border-white px-6 font-display text-lg font-bold tracking-wide text-white uppercase hover:bg-white hover:text-drexel-navy focus-visible:outline-white"
            >
              Find resources
            </Link>
          </div>
        </div>
      </section>

      {announcement && (
        <section aria-labelledby="announcement-title" className="mx-auto max-w-6xl px-5 pt-8 sm:px-8">
          <div className="border-l-8 border-drexel-gold bg-white p-6 shadow-sm">
            <h2 id="announcement-title" className="text-2xl font-bold">{announcement.title}</h2>
            <p className="mt-3">{announcement.summary}</p>
            {announcement.link && <EditorialLinks links={[announcement.link]} />}
          </div>
        </section>
      )}

      <section aria-labelledby="upcoming" className="mx-auto max-w-6xl px-5 pt-12 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="upcoming" className="text-3xl sm:text-4xl">
            Upcoming events
          </h2>
          <Link href="/events/" className="inline-flex min-h-11 items-center font-display text-lg font-bold tracking-wide text-drexel-blue uppercase hover:underline">
            See all events →
          </Link>
        </div>
        {source === "sample" && (
          <p className="mt-2 text-sm text-slate-600">Preview content. Real events appear once Sanity is connected.</p>
        )}
        {upcoming.length > 0 ? (
          <ul className="mt-5 grid gap-4 md:grid-cols-3">
            {upcoming.map(({ slug, title, summary, startsAt, status, modality }) => {
              const when = formatEasternDate(startsAt);
              const flag = status && status !== "scheduled" ? eventStatusLabel[status] : null;
              return (
                <li key={slug} className="flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm">
                  {(when || flag) && (
                    <p className="text-sm font-semibold">
                      {flag && <span className="mr-2 bg-drexel-navy px-2 py-0.5 font-display tracking-wide text-white uppercase">{flag}</span>}
                      {when && <time dateTime={startsAt ?? undefined}>{when}</time>}
                    </p>
                  )}
                  <h3 className="mt-2 text-2xl">
                    <Link href={`/events/${slug}/`} className="hover:text-drexel-blue hover:underline">
                      {title}
                    </Link>
                  </h3>
                  {modality && <p className="text-sm text-slate-600">{modality}</p>}
                  <p className="mt-2 text-slate-700">{summary}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-5 border border-slate-200 bg-white p-5">
            No events are scheduled right now.{" "}
            <a href={dragonLink} className="font-semibold underline">
              Check DragonLink
            </a>{" "}
            for the latest.
          </p>
        )}
      </section>

      <section aria-labelledby="explore" className="mx-auto max-w-6xl px-5 pt-12 sm:px-8">
        <h2 id="explore" className="text-3xl sm:text-4xl">
          Explore GSA
        </h2>
        <ul className="mt-5 grid gap-4 md:grid-cols-3">
          {quickLinks.map(({ href, title, text }) => (
            <li key={href}>
              <Link
                href={href}
                className="group block h-full border border-slate-200 bg-white p-5 shadow-sm hover:border-drexel-navy"
              >
                <span className="font-display text-2xl font-bold tracking-wide text-drexel-navy uppercase group-hover:underline">{title} →</span>
                <span className="mt-2 block text-slate-700">{text}</span>
              </Link>
            </li>
          ))}
        </ul>
        {settings?.homeShortcuts?.length ? (
          <div className="mt-4">
            <h3 className="sr-only">More quick links</h3>
            <EditorialLinks links={settings.homeShortcuts} />
          </div>
        ) : null}
      </section>

      {newsletter?.link && (
        <section aria-labelledby="newsletter-title" className="mx-auto max-w-6xl px-5 pt-12 sm:px-8">
          <div className="bg-drexel-gold p-6 text-drexel-navy sm:p-8">
            <h2 id="newsletter-title" className="text-3xl">Graduate Student Newsletter</h2>
            <p className="mt-3 font-semibold">{newsletter.title}</p>
            <p className="mt-1 font-serif text-lg italic">{newsletter.summary}</p>
            <EditorialLinks links={[newsletter.link]} />
          </div>
        </section>
      )}

      <div className="pb-12" />
    </>
  );
}
