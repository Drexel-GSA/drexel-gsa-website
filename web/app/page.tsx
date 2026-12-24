import type { Metadata } from "next";
import Link from "next/link";
import { FilmStrip, FilmStripPhone, type Frame } from "@/components/home/film-strip";
import { CmsImage } from "@/components/cms-image";
import { EditorialLinks } from "@/components/editorial";
import { dateBlock, longDate, recentHighlights, weekdayTime } from "@/components/home/data";
import { EventCard } from "@/components/home/event-card";
import { LiveUpcoming } from "@/components/live/live";
import { BUILT_AT } from "@/lib/build-time";
import { EventRail } from "@/components/home/event-rail";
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
  const [{ source, items }, { newsletter, settings }] = await Promise.all([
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
  // The film strip: recent event photos (with a description, from Sanity), one per event first, each linking to its event.
  type Photo = NonNullable<(typeof highlights)[number]["image"]>;
  const usable = (p: Photo | null | undefined): p is Photo => !!(p?.alt?.trim() && p.width && p.height && p.url && publicUrl(p.url) && new URL(p.url).hostname === "cdn.sanity.io");
  const photoSrc = (url: string, w: number) => {
    const u = new URL(url);
    u.searchParams.set("w", String(w)); u.searchParams.set("fit", "max"); u.searchParams.set("auto", "format"); u.searchParams.set("q", "70");
    return u.href;
  };
  const stripEvents = recentHighlights(items, 8);
  const candidates = [
    ...stripEvents.map((e) => ({ e, p: e.image })),
    ...stripEvents.flatMap((e) => (e.gallery ?? []).map((p) => ({ e, p }))),
  ].filter((c): c is { e: (typeof stripEvents)[number]; p: Photo } => usable(c.p));
  const frames: Frame[] = candidates
    .filter((c, i) => candidates.findIndex((d) => d.p.url === c.p.url) === i)
    .slice(0, 12)
    .map(({ e, p }) => ({
      key: p.url!, alt: p.alt!.trim(), event: e.title, href: `/events/${e.slug}/`,
      src: photoSrc(p.url!, 480), srcSet: `${photoSrc(p.url!, 320)} 320w, ${photoSrc(p.url!, 480)} 480w, ${photoSrc(p.url!, 720)} 720w`,
    }));

    const wrap = "mx-auto w-full max-w-7xl px-5 sm:px-8";
  const eyebrow = "text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase";
  const h2 = "mt-2 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none";

  return (
    <>
      <section className="relative isolate overflow-hidden bg-drexel-navy text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(90deg,black,transparent_70%)]" />
        <div className={`${wrap} relative grid items-center gap-10 pt-14 pb-14 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-14 lg:pt-20 lg:pb-20`}>
          <div className="min-w-0 motion-safe:animate-fade-up">
            <p className="text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">Drexel University · Graduate Student Association</p>
            <h1 className="mt-4 max-w-[14ch] text-[clamp(2.5rem,4vw+1rem,4.25rem)] leading-[0.95] text-white">
              <span className="sr-only">Drexel Graduate Student Association: </span>
              Your graduate community at Drexel
            </h1>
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
            {frames.length > 0 && <div className="mt-8 mb-14 lg:hidden"><FilmStripPhone frames={frames} /></div>}
            <div className="mt-8 max-w-xl">
              <LiveUpcoming times={timesOf(heroCandidates)} limit={1} builtAt={BUILT_AT} fallback={null}>
                {heroCandidates.map((nextUp) => {
                  const nextBlock = dateBlock(nextUp.startsAt);
                  return (
                    <Link
                      key={nextUp.anchor ?? nextUp.slug}
                      href={nextUp.anchor ? `/events/${nextUp.slug}/#${nextUp.anchor}` : `/events/${nextUp.slug}/`}
                      className="group relative flex items-center gap-4 border border-white/15 bg-drexel-navy-dark/70 p-4 hover:border-drexel-gold focus-visible:outline-white motion-safe:animate-fade-up motion-safe:transition-colors motion-safe:[animation-delay:150ms]"
                    >
                      <span className="absolute -top-px left-4 h-1 w-12 bg-drexel-gold" aria-hidden="true" />
                      {nextBlock && (
                        <span aria-hidden="true" className="flex w-16 shrink-0 flex-col items-center bg-drexel-gold py-2 text-drexel-navy">
                          <span className="font-display text-xs font-bold tracking-[0.18em] uppercase">{nextBlock.month}</span>
                          <span className="font-display text-4xl leading-none font-bold">{nextBlock.day}</span>
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">
                          <span className="relative flex h-2 w-2" aria-hidden="true">
                            <span className="absolute inline-flex h-full w-full rounded-full bg-drexel-gold opacity-60 motion-safe:animate-ping" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-drexel-gold" />
                          </span>
                          Next up
                        </span>
                        <span className="mt-1 block truncate font-display text-xl leading-tight font-bold tracking-wide uppercase group-hover:text-drexel-gold">{nextUp.title}</span>
                        <span className="mt-0.5 block text-sm text-slate-300">
                          <time dateTime={nextUp.startsAt ?? undefined}>
                            {longDate(nextUp.startsAt)} · {weekdayTime(nextUp.startsAt)?.split(" · ")[1]}
                          </time>
                          {nextUp.dateTentative && <span className="text-amber-300"> (tentative)</span>}
                          {nextUp.modality && <> · {nextUp.modality}</>}
                        </span>
                      </span>
                      <span aria-hidden="true" className="arrow-nudge shrink-0 font-display text-2xl text-drexel-gold">→</span>
                    </Link>
                  );
                })}
              </LiveUpcoming>
            </div>
          </div>

          {frames.length > 0 ? (
            <div className="relative hidden min-w-0 motion-safe:animate-fade-up motion-safe:[animation-delay:100ms] lg:block">
              <FilmStrip frames={frames} />
            </div>
          ) : (
            <div aria-hidden="true" className="relative mx-auto hidden aspect-square w-full max-w-md lg:block">
              <div className="absolute inset-6 rotate-45 border-[28px] border-drexel-gold/25" />
              <div className="absolute inset-20 rotate-45 bg-drexel-gold/10" />
              <div className="absolute inset-[38%] rotate-45 bg-drexel-gold" />
            </div>
          )}
        </div>
      </section>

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

