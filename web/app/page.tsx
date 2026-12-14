import Link from "next/link";
import { CmsImage } from "@/components/cms-image";
import { EditorialLinks } from "@/components/editorial";
import { dateBlock, eventsThisAcademicYear, recentHighlights } from "@/components/home/data";
import { Reveal } from "@/components/motion/reveal";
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
  const [{ source, items }, { newsletter, settings, resources, organizations }] = await Promise.all([
    getPublishedEvents(),
    getSiteContent(),
  ]);
  const announcement = settings?.featuredAnnouncement;
  const dragonLink = publicUrl(settings?.dragonLinkUrl) ?? officialLinks.dragonLink;

  // Phase 4 adds a live clock refresh after the page loads.
  const upcoming = upcomingEvents(items);
  const nextUp = upcoming.find((e) => e.startsAt);
  const highlights = recentHighlights(items);
  const photos = items.reduce((n, e) => n + (e.gallery?.length ?? 0), 0);
  const stats = [
    { value: eventsThisAcademicYear(items), label: "Events this academic year" },
    { value: organizations.length, label: "Graduate organizations" },
    { value: resources.length, label: "Campus resources" },
    { value: photos, label: "Photos shared" },
  ].filter((s) => s.value > 0);

  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pt-6 sm:px-8 sm:pt-12">
        <div className="hero-drift relative overflow-hidden border-l-8 border-drexel-gold bg-drexel-navy px-6 py-10 text-white shadow-md sm:px-12 sm:py-14">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -bottom-24 hidden h-72 w-72 rotate-45 border-[28px] border-drexel-gold/15 sm:block" />
          {nextUp && (
            <Link
              href={`/events/${nextUp.slug}/`}
              className="relative mb-6 inline-flex min-h-11 max-w-full items-center gap-3 border border-white/30 bg-drexel-navy-dark/60 py-1.5 pr-4 pl-1.5 text-sm hover:border-drexel-gold focus-visible:outline-white motion-safe:animate-fade-up"
            >
              <span className="bg-drexel-gold px-2 py-1 font-display font-bold tracking-wide text-drexel-navy uppercase">Next up</span>
              <span className="truncate font-semibold">{nextUp.title}</span>
              <time dateTime={nextUp.startsAt ?? undefined} className="hidden shrink-0 text-slate-200 sm:inline">
                {formatEasternDate(nextUp.startsAt)}
              </time>
            </Link>
          )}
          <h1 className="relative max-w-3xl text-5xl text-white sm:text-7xl">
            <span className="sr-only">Drexel Graduate Student Association: </span>
            Your graduate community at Drexel
          </h1>
          <p className="relative mt-5 max-w-xl font-serif text-xl leading-relaxed text-slate-100 italic">
            Find graduate student events, explore campus resources, and connect with the Drexel community.
          </p>
          <div className="relative mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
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

      {stats.length > 0 && (
        <Reveal as="section" aria-label="GSA at a glance" className="mx-auto max-w-6xl px-5 pt-6 sm:px-8">
          <dl className="grid grid-cols-2 border-t-4 border-drexel-gold bg-white shadow-sm md:grid-cols-4">
            {stats.map(({ value, label }, i) => (
              <div key={label} className={`flex flex-col gap-1 px-5 py-5 ${i > 0 ? "md:border-l" : ""} ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t md:border-t-0" : ""} border-slate-200`}>
                <dt className="text-sm font-semibold text-slate-600">{label}</dt>
                <dd className="order-first font-display text-5xl leading-none font-bold text-drexel-navy">{value}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      )}

      {announcement && (
        <Reveal as="section" aria-labelledby="announcement-title" className="mx-auto max-w-6xl px-5 pt-8 sm:px-8">
          <div className="border-l-8 border-drexel-gold bg-white p-6 shadow-sm">
            <h2 id="announcement-title" className="text-2xl font-bold">{announcement.title}</h2>
            <p className="mt-3">{announcement.summary}</p>
            {announcement.link && <EditorialLinks links={[announcement.link]} />}
          </div>
        </Reveal>
      )}

      <Reveal as="section" aria-labelledby="upcoming" className="mx-auto max-w-6xl px-5 pt-12 sm:px-8">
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
          <ul className="-mx-5 mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-3 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0">
            {upcoming.map(({ slug, title, summary, startsAt, status, modality, category }, i) => {
              const when = formatEasternDate(startsAt);
              const block = dateBlock(startsAt);
              const flag = status && status !== "scheduled" ? eventStatusLabel[status] : null;
              return (
                <Reveal as="li" delay={i * 90} key={slug} className="group flex w-[82%] shrink-0 snap-start flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white shadow-sm transition-shadow hover:shadow-md md:w-auto">
                  <div className="flex items-stretch gap-4 p-5 pb-0">
                    <div className="flex w-16 shrink-0 flex-col items-center justify-center bg-drexel-navy py-2 text-white" aria-hidden="true">
                      <span className="font-display text-3xl leading-none font-bold">{block?.day ?? "TBA"}</span>
                      {block && <span className="font-display text-sm tracking-widest text-drexel-gold uppercase">{block.month}</span>}
                    </div>
                    <div className="min-w-0">
                      {category && <p className="font-display text-sm font-bold tracking-widest text-drexel-blue uppercase">{category}</p>}
                      {flag && <span className="mt-1 inline-block bg-drexel-navy px-2 py-0.5 font-display text-sm tracking-wide text-white uppercase">{flag}</span>}
                      {when && <p className="mt-1 text-sm font-semibold"><time dateTime={startsAt ?? undefined}>{when}</time></p>}
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-5 pt-3">
                    <h3 className="text-2xl">
                      <Link href={`/events/${slug}/`} className="underline-grow hover:text-drexel-blue">
                        {title}
                      </Link>
                    </h3>
                    {modality && <p className="text-sm text-slate-600">{modality}</p>}
                    <p className="mt-2 text-slate-700">{summary}</p>
                  </div>
                </Reveal>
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
      </Reveal>

      {highlights.length > 0 && (
        <Reveal as="section" aria-labelledby="highlights" className="mx-auto max-w-6xl px-5 pt-12 sm:px-8">
          <h2 id="highlights" className="text-3xl sm:text-4xl">Recent highlights</h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">
            {highlights.map(({ slug, title, startsAt, category, image, gallery }, i) => {
              const photo = gallery?.[0] ?? image;
              const block = dateBlock(startsAt);
              return (
                <Reveal as="li" delay={i * 90} key={slug} className="group flex flex-col bg-white shadow-sm">
                  {photo?.url ? (
                    <CmsImage image={photo} maxWidth={600} className="aspect-[4/3] overflow-hidden [&_img]:h-full [&_img]:w-full [&_img]:object-cover" />
                  ) : (
                    <div aria-hidden="true" className="relative flex aspect-[4/3] flex-col justify-end overflow-hidden border-l-8 border-drexel-gold bg-drexel-navy p-5 text-white">
                      <div className="absolute -top-10 -right-10 h-40 w-40 rotate-45 border-[20px] border-drexel-gold/20 transition-transform duration-500 motion-safe:group-hover:rotate-[60deg]" />
                      {category && <span className="font-display text-sm font-bold tracking-widest text-drexel-gold uppercase">{category}</span>}
                      {block && <span className="font-display text-5xl leading-none font-bold uppercase">{block.month} {block.day}</span>}
                    </div>
                  )}
                  <div className="border-t-4 border-drexel-gold p-5">
                    {block && <p className="text-sm font-semibold text-slate-600"><time dateTime={startsAt ?? undefined}>{block.short}</time></p>}
                    <h3 className="mt-1 text-2xl">
                      <Link href={`/events/${slug}/`} className="underline-grow hover:text-drexel-blue">{title}</Link>
                    </h3>
                  </div>
                </Reveal>
              );
            })}
          </ul>
        </Reveal>
      )}

      <Reveal as="section" aria-labelledby="explore" className="mx-auto max-w-6xl px-5 pt-12 sm:px-8">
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
                <span className="font-display text-2xl font-bold tracking-wide text-drexel-navy uppercase underline-grow">{title} →</span>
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
      </Reveal>

      {newsletter?.link && (
        <Reveal as="section" aria-labelledby="newsletter-title" className="mx-auto max-w-6xl px-5 pt-12 sm:px-8">
          <div className="border-l-8 border-drexel-navy bg-drexel-gold p-6 text-drexel-navy sm:p-8">
            <h2 id="newsletter-title" className="text-3xl">Graduate Student Newsletter</h2>
            <p className="mt-3 font-semibold">{newsletter.title}</p>
            <p className="mt-1 font-serif text-lg italic">{newsletter.summary}</p>
            <EditorialLinks links={[newsletter.link]} />
          </div>
        </Reveal>
      )}

      <div className="pb-12" />
    </>
  );
}
