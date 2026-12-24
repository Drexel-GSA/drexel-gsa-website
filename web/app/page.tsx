import type { Metadata } from "next";
import Link from "next/link";
import { CmsImage } from "@/components/cms-image";
import { EditorialLinks } from "@/components/editorial";
import { dateBlock, eventsThisAcademicYear, longDate, recentHighlights, weekdayTime } from "@/components/home/data";
import { EventCard } from "@/components/home/event-card";
import { LiveUpcoming } from "@/components/live/live";
import { BUILT_AT } from "@/lib/build-time";
import { EventRail } from "@/components/home/event-rail";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { getSiteContent } from "@/lib/content";
import { buildMetadata, siteNameOf } from "@/lib/seo";
import { getPublishedEvents, upcomingEvents } from "@/lib/events";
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

/** What Google shows for searches like "drexel gsa": Studio → Search & sharing → Home page in Google. */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  const name = siteNameOf(seo);
  const m = buildMetadata(seo, { path: "/", title: name, description: seo?.home?.description ?? seo?.defaultDescription, own: { title: seo?.home?.title || name } });
  return m;
}

export default async function Home() {
  const [{ source, items }, { newsletter, settings, resources, organizations }] = await Promise.all([
    getPublishedEvents(),
    getSiteContent(),
  ]);
  const announcement = settings?.featuredAnnouncement;
  const dragonLink = publicUrl(settings?.dragonLinkUrl) ?? officialLinks.dragonLink;

  // Extra candidates so the browser can drop events that end between rebuilds.
  const upcoming = upcomingEvents(items, 8);
  const heroCandidates = upcoming.filter((e) => e.startsAt).slice(0, 4);
  const timesOf = (list: typeof upcoming) => list.map(({ startsAt, endsAt }) => ({ startsAt, endsAt }));
  const highlights = recentHighlights(items);
  const heroPhoto = highlights.flatMap(e => [...(e.gallery ?? []), e.image]).find(p => p?.alt?.trim() && p.width && p.height && p.url && publicUrl(p.url) && new URL(p.url).hostname === "cdn.sanity.io");
  const photos = items.reduce((n, e) => n + (e.gallery?.length ?? 0), 0);
  const stats = [
    { value: eventsThisAcademicYear(items), label: "Events this academic year" },
    { value: organizations.length, label: "Graduate organizations" },
    { value: resources.length, label: "Campus resources" },
    { value: photos, label: "Photos shared" },
  ].filter((s) => s.value > 0);

    const wrap = "mx-auto w-full max-w-7xl px-5 sm:px-8";
  const eyebrow = "text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase";
  const h2 = "mt-2 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none";

  return (
    <>
      <section className="hero-drift relative overflow-hidden bg-drexel-navy text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(90deg,transparent,black_60%)]" />
        <div className={`${wrap} relative grid items-center gap-10 pt-12 pb-24 sm:pt-16 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-16 lg:pt-20 lg:pb-32`}>
          <div className="motion-safe:animate-fade-up">
            <p className="text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">Drexel University · Graduate Student Association</p>
            <h1 className="mt-4 max-w-[14ch] text-[clamp(2.5rem,5vw+1rem,4.75rem)] leading-[0.95] text-white">
              <span className="sr-only">Drexel Graduate Student Association: </span>
              Your graduate community at Drexel
            </h1>
            <p className="mt-6 max-w-xl font-serif text-[clamp(1.125rem,0.5vw+1rem,1.3125rem)] leading-relaxed text-slate-200 italic">
              Events, support and connections for graduate students.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/events/"
                className="group inline-flex min-h-12 items-center justify-center gap-2 bg-drexel-gold px-6 font-display text-lg font-bold tracking-wide text-drexel-navy uppercase shadow-[0_6px_20px_-6px_rgb(255_198_0/0.6)] hover:bg-white focus-visible:outline-white active:translate-y-px motion-safe:transition-colors"
              >
                Explore events <span aria-hidden="true" className="arrow-nudge">→</span>
              </Link>
              <Link
                href="/resources/"
                className="inline-flex min-h-12 items-center justify-center border-2 border-white/80 px-6 font-display text-lg font-bold tracking-wide text-white uppercase hover:border-white hover:bg-white hover:text-drexel-navy focus-visible:outline-white active:translate-y-px motion-safe:transition-colors"
              >
                Find resources
              </Link>
            </div>
          </div>

          <div className="min-w-0 space-y-4">
          {heroPhoto && <div className="overflow-hidden rounded-sm border border-white/20"><CmsImage image={heroPhoto} maxWidth={1200} className="[&>img]:aspect-[16/9] [&>img]:w-full [&>img]:object-cover [&>figcaption]:px-3 [&>figcaption]:pb-2 [&>figcaption]:text-slate-200" /></div>}
          <LiveUpcoming
            times={timesOf(heroCandidates)}
            limit={1}
            builtAt={BUILT_AT}
            fallback={
            <div aria-hidden="true" className={heroPhoto ? "hidden" : "relative mx-auto hidden aspect-square w-full max-w-sm lg:block"}>
              {!heroPhoto && <><div className="absolute inset-8 rotate-45 border-[28px] border-drexel-gold/20" />
              <div className="absolute inset-24 rotate-45 bg-drexel-gold/10" /></>}
            </div>
            }
          >
            {heroCandidates.map((nextUp) => {
              const nextBlock = dateBlock(nextUp.startsAt);
              return (
                <Link
                  key={nextUp.anchor ?? nextUp.slug}
                  href={nextUp.anchor ? `/events/${nextUp.slug}/#${nextUp.anchor}` : `/events/${nextUp.slug}/`}
                  className="group relative block border border-white/15 bg-drexel-navy-dark/70 p-6 shadow-2xl backdrop-blur-sm hover:border-drexel-gold focus-visible:outline-white sm:p-8 motion-safe:animate-fade-up motion-safe:transition-colors motion-safe:[animation-delay:150ms]"
                >
                  <span className="absolute -top-px left-6 h-1 w-16 bg-drexel-gold sm:left-8" aria-hidden="true" />
                  <span className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">
                    <span className="relative flex h-2 w-2" aria-hidden="true">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-drexel-gold opacity-60 motion-safe:animate-ping" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-drexel-gold" />
                    </span>
                    Next up
                  </span>
                  <span className="mt-5 flex items-start gap-5">
                    {nextBlock && (
                      <span aria-hidden="true" className="flex w-20 shrink-0 flex-col items-center bg-drexel-gold py-3 text-drexel-navy">
                        <span className="font-display text-sm font-bold tracking-[0.18em] uppercase">{nextBlock.month}</span>
                        <span className="font-display text-5xl leading-none font-bold">{nextBlock.day}</span>
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block font-display text-[clamp(1.5rem,1.5vw+1rem,2.125rem)] leading-[1.05] font-bold tracking-wide text-balance uppercase">{nextUp.title}</span>
                      <span className="mt-2 block text-sm text-slate-300">
                        <time dateTime={nextUp.startsAt ?? undefined}>
                          {longDate(nextUp.startsAt)} · {weekdayTime(nextUp.startsAt)?.split(" · ")[1]}
                        </time>
                        {nextUp.dateTentative && <span className="text-amber-300"> (tentative)</span>}
                        {nextUp.modality && <> · {nextUp.modality}</>}
                      </span>
                    </span>
                  </span>
                  <span className="mt-5 line-clamp-2 block text-slate-200">{nextUp.summary}</span>
                  <span className="mt-6 flex items-center justify-between border-t border-white/15 pt-4 font-display text-base font-bold tracking-wide uppercase">
                    <span className="group-hover:text-drexel-gold">Event details</span>
                    <span aria-hidden="true" className="arrow-nudge text-drexel-gold">→</span>
                  </span>
                </Link>
              );
            })}
          </LiveUpcoming>
          </div>
        </div>
      </section>

      {stats.length > 0 && (
        <section aria-label="GSA at a glance" className={`${wrap} relative z-10 -mt-12`}>
          <dl className={`grid ${stats.length === 3 ? "grid-cols-3" : stats.length === 4 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2"} border-t-4 border-drexel-gold bg-white shadow-lg`}>
            {stats.map(({ value, label }, i) => (
              <div key={label} className={`flex flex-col gap-2 border-slate-200 px-4 py-6 sm:px-7 ${stats.length === 4 ? `${i > 0 ? "md:border-l" : ""} ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t md:border-t-0" : ""}` : i > 0 ? (stats.length === 3 ? "border-l" : i % 2 ? "border-l" : "border-t") : ""}`}>
                <dt className="text-sm leading-snug font-semibold text-slate-600">{label}</dt>
                <dd className="order-first font-display text-[clamp(2.75rem,3vw+1.5rem,3.75rem)] leading-none font-bold text-drexel-navy">
                  <CountUp value={value} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {announcement && (
        <Reveal as="section" aria-labelledby="announcement-title" className={`${wrap} pt-12`}>
          <div className="border-l-8 border-drexel-gold bg-white p-6 shadow-sm sm:p-8">
            <p className={eyebrow}>Announcement</p>
            <h2 id="announcement-title" className="mt-2 text-3xl">{announcement.title}</h2>
            <p className="mt-3 max-w-prose text-[1.0625rem] leading-relaxed text-slate-700">{announcement.summary}</p>
            {announcement.link && <EditorialLinks links={[announcement.link]} />}
          </div>
        </Reveal>
      )}

      <section aria-labelledby="upcoming" className={`${wrap} pt-16 md:pt-24`}>
        <Reveal className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className={eyebrow}>What’s on</p>
            <h2 id="upcoming" className={h2}>Upcoming events</h2>
          </div>
          <Link href="/events/" className="group inline-flex min-h-11 items-center gap-1 font-display text-lg font-bold tracking-wide text-drexel-blue uppercase">
            <span className="underline-grow">See all events</span> <span aria-hidden="true" className="arrow-nudge">→</span>
          </Link>
        </Reveal>
        {source === "sample" && (
          <p className="mt-2 text-sm text-slate-600">Preview content. Real events appear once Sanity is connected.</p>
        )}
        <div className="mt-8">
            <EventRail
              label="Upcoming events"
              gridClassName="md:grid md:grid-cols-2 lg:grid-cols-3"
              times={timesOf(upcoming)}
              builtAt={BUILT_AT}
              empty={
                <p className="border border-slate-200 bg-white p-6">
                  No events are scheduled right now.{" "}
                  <a href={dragonLink} className="font-semibold text-drexel-blue underline">
                    Check DragonLink
                  </a>{" "}
                  for the latest.
                </p>
              }
            >
              {upcoming.map((event, i) => (
                <Reveal
                  as="li"
                  delay={i * 100}
                  key={event.anchor ?? event.slug}
                  className="w-[85%] shrink-0 snap-start sm:w-[60%] md:w-auto"
                >
                  <EventCard event={event} />
                </Reveal>
              ))}
            </EventRail>
        </div>
      </section>

      {highlights.length > 0 && (
        <section aria-labelledby="highlights" className={`${wrap} pt-16 md:pt-24`}>
          <Reveal className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div>
              <p className={eyebrow}>From the archive</p>
              <h2 id="highlights" className={h2}>Recent highlights</h2>
            </div>
            <Link href="/gallery/" className="group inline-flex min-h-11 items-center gap-1 font-display text-lg font-bold tracking-wide text-drexel-blue uppercase">
              <span className="underline-grow">See the full gallery</span> <span aria-hidden="true" className="arrow-nudge">→</span>
            </Link>
          </Reveal>
          <ul className="mt-8 grid auto-rows-[minmax(15rem,auto)] gap-4 md:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2">
            {highlights.map(({ slug, anchor, title, startsAt, category, image, gallery }, i) => {
              const photo = gallery?.[0] ?? image;
              const block = dateBlock(startsAt);
              const feature = i === 0;
              return (
                <Reveal
                  as="li"
                  delay={i * 100}
                  key={anchor ?? slug}
                  className={`group relative isolate flex min-h-60 flex-col justify-end overflow-hidden bg-drexel-navy text-white shadow-sm motion-safe:transition-shadow motion-safe:duration-300 hover:shadow-lg ${feature ? "md:col-span-2 lg:row-span-2 lg:min-h-[28rem]" : "lg:col-span-2"}`}
                >
                  {photo?.url ? (
                    <CmsImage
                      image={photo}
                      maxWidth={feature ? 1000 : 700}
                      className="absolute inset-0 -z-10 [&_img]:h-full [&_img]:w-full [&_img]:object-cover motion-safe:[&_img]:transition-transform motion-safe:[&_img]:duration-700 motion-safe:group-hover:[&_img]:scale-105"
                    />
                  ) : (
                    <div aria-hidden="true" className="hero-drift absolute inset-0 -z-10">
                      <div className="absolute -top-12 -right-12 h-48 w-48 rotate-45 border-[22px] border-drexel-gold/20 motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:rotate-[60deg]" />
                      {block && <span className="absolute top-5 left-5 font-display text-6xl leading-none font-bold text-white/15 uppercase sm:left-6">{block.month} {block.day}</span>}
                    </div>
                  )}
                  <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-drexel-navy-dark via-drexel-navy-dark/60 to-transparent" />
                  <div className="p-5 sm:p-6">
                    <p className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-[0.14em] uppercase">
                      {category && <span className="bg-drexel-gold px-2 py-0.5 text-drexel-navy">{category}</span>}
                      {block && <time dateTime={startsAt ?? undefined} className="text-slate-200">{block.short}</time>}
                    </p>
                    <h3 className={`mt-3 leading-[1.05] text-white ${feature ? "text-[clamp(1.75rem,2vw+1rem,2.5rem)]" : "text-2xl"}`}>
                      <Link href={anchor ? `/events/${slug}/#${anchor}` : `/events/${slug}/`} className="underline-grow after:absolute after:inset-0 after:content-[''] focus-visible:outline-white">{title}</Link>
                    </h3>
                  </div>
                </Reveal>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="explore" className={`${wrap} pt-16 md:pt-24`}>
        <Reveal>
          <p className={eyebrow}>Start here</p>
          <h2 id="explore" className={h2}>Explore GSA</h2>
        </Reveal>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {quickLinks.map(({ href, title, text }, i) => (
            <Reveal as="li" delay={i * 100} key={href}>
              <Link
                href={href}
                className="group flex h-full flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm hover:shadow-lg motion-safe:transition motion-safe:duration-300 motion-safe:ease-out motion-safe:hover:-translate-y-1"
              >
                <span aria-hidden="true" className="font-display text-sm font-bold tracking-[0.18em] text-slate-400">0{i + 1}</span>
                <span className="mt-3 font-display text-2xl leading-[1.1] font-bold tracking-wide text-drexel-navy uppercase">
                  <span className="underline-grow">{title}</span>
                </span>
                <span className="mt-2 block text-[1.0625rem] leading-relaxed text-slate-700">{text}</span>
                <span aria-hidden="true" className="arrow-nudge mt-auto pt-5 text-xl text-drexel-blue">→</span>
              </Link>
            </Reveal>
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
        <Reveal as="section" aria-labelledby="newsletter-title" className={`${wrap} pt-16 md:pt-24`}>
          <div className="relative overflow-hidden bg-drexel-gold p-6 text-drexel-navy sm:p-10 md:grid md:grid-cols-[1fr_auto] md:items-center md:gap-10">
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -bottom-20 h-64 w-64 rotate-45 border-[26px] border-drexel-navy/10" />
            <div className="relative">
              <p className="text-xs font-bold tracking-[0.18em] uppercase">Newsletter</p>
              <h2 id="newsletter-title" className="mt-2 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none">Graduate Student Newsletter</h2>
              <p className="mt-4 font-semibold">{newsletter.title}</p>
              <p className="mt-1 max-w-prose font-serif text-lg italic">{newsletter.summary}</p>
            </div>
            <div className="relative">
              <EditorialLinks links={[newsletter.link]} />
            </div>
          </div>
        </Reveal>
      )}
    </>
  );
}

