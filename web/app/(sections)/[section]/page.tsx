import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Directory } from "@/components/directory";
import { EditorialBody, EditorialLinks, splitGoals } from "@/components/editorial";
import { CopyEmail } from "@/components/sections/copy-email";
import { ArrowIcon, ExternalIcon, PageHeader, type HeaderStat } from "@/components/sections/page-header";
import { RequestForm } from "@/components/forms/request-form";
import { Reveal } from "@/components/motion/reveal";
import { getSiteContent, type EditorialLink } from "@/lib/content";
import { publicEmail, publicUrl } from "@/lib/sanity";
import { buildMetadata } from "@/lib/seo";
import { isSection, officialLinks, optionalSections, sections } from "@/lib/site";

type SectionPageProps = { params: Promise<{ section: string }> };

export const dynamicParams = false;

export async function generateStaticParams() {
  // The Alumni page is only built once it is switched on; until then /alumni/ is a 404.
  const { alumniPage } = await getSiteContent();
  const off = new Set<string>(alumniPage?.enabled ? [] : optionalSections);
  return Object.keys(sections).filter((s) => !off.has(s)).map((section) => ({ section }));
}

async function resolveSection(params: SectionPageProps["params"]) {
  const { section } = await params;
  if (!isSection(section)) notFound();

  const content = await getSiteContent();
  const page = section === "about" ? content.aboutPage
    : section === "get-involved" ? content.getInvolvedPage
    : section === "alumni" ? content.alumniPage
    : null;
  if (section === "alumni" && !content.alumniPage?.enabled) notFound();
  const defaults = sections[section];

  return {
    section, page, content, defaults,
    title: page?.title || defaults.title,
    intro: page?.intro || defaults.description,
  };
}

export async function generateMetadata({ params }: SectionPageProps): Promise<Metadata> {
  const { title, intro, page, content } = await resolveSection(params);
  const { section } = await params;
  return buildMetadata(content.seo, { path: `/${section}/`, title, description: intro, own: page?.seo });
}

const buttonClass = "group inline-flex min-h-12 items-center gap-2 bg-drexel-navy px-6 font-semibold text-white transition-colors duration-200 hover:bg-drexel-blue";
const heroButton = "group inline-flex min-h-12 items-center gap-2 bg-drexel-gold px-6 font-semibold text-drexel-navy transition-colors duration-200 hover:bg-white";

function OfficialLink({ href, label, hero }: { href: string; label: string; hero?: boolean }) {
  return (
    <a href={href} className={hero ? heroButton : buttonClass}>
      {label}
      {href.startsWith("https:") ? <ExternalIcon /> : <ArrowIcon />}
    </a>
  );
}

export default async function SectionPage({ params }: SectionPageProps) {
  const { section, page, content, defaults, title, intro } = await resolveSection(params);
  const email = publicEmail(content.settings?.email, officialLinks.email);

  const cats = (list: { category?: string | null }[]) => new Set(list.map((e) => e.category || "Other")).size;
  const stats: HeaderStat[] | undefined =
    section === "resources" ? [{ value: String(content.resources.length), label: "Resources" }, { value: String(cats(content.resources)), label: "Categories" }]
    : section === "organizations" ? [{ value: String(content.organizations.length), label: "Organizations" }, { value: String(cats(content.organizations)), label: "Categories" }]
    : section === "about" && content.settings?.currentBoardTerm?.members?.length ? [{ value: String(content.settings.currentBoardTerm.members.length), label: "Board members" }, { value: content.settings.currentBoardTerm.academicYear ?? "", label: "Academic year" }]
    : undefined;
  const heroLink = section === "resources" || section === "organizations" ? defaults.link : null;

  return (
    <>
      <PageHeader title={title} intro={intro} stats={stats}>
        {heroLink && <OfficialLink hero href={heroLink.href} label={heroLink.label} />}
        {section === "resources" && (
          <Link href="/campus-map/" className="group inline-flex min-h-12 items-center gap-2 border-2 border-white/70 px-6 font-semibold text-white transition-colors duration-200 hover:border-drexel-gold hover:text-drexel-gold">
            Campus map<ArrowIcon />
          </Link>
        )}
      </PageHeader>
      <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 md:py-24">
        {section === "about" && <About page={page} content={content} href={defaults.link.href} label={defaults.link.label} />}
        {section === "resources" && (
<Directory entries={content.resources} noun="resources" />
        )}
        {section === "organizations" && (
<>
            <Directory entries={content.organizations} noun="organizations" allowAlphabetical />
            <p className="mt-12"><Link href="/sponsored-awards/" className="group inline-flex min-h-12 items-center gap-2 bg-drexel-navy px-6 font-semibold text-white hover:bg-drexel-blue">Past sponsored organization awards<ArrowIcon /></Link></p>
          </>
        )}
        {section === "get-involved" && <GetInvolved page={page} email={email} eboard={content.settings?.eboardApplication} />}
        {section === "alumni" && <Alumni page={page} email={email} />}
        {section === "contact" && (
          <Contact
            email={email}
            socials={content.settings?.socialLinks}
            dragonLink={publicUrl(content.settings?.dragonLinkUrl) ?? officialLinks.dragonLink}
          />
        )}
      </div>
    </>
  );
}

type Content = Awaited<ReturnType<typeof getSiteContent>>;
type Page = Content["aboutPage"];

const eyebrow = "text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase";
const h2 = "mt-3 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none text-balance text-drexel-navy";

function About({ page, content, href, label }: { page: Page; content: Content; href: string; label: string }) {
  const { body, heading, goals, after } = splitGoals(page?.body);
  const board = content.settings?.currentBoardTerm;
  const members = board?.members ?? [];
  // Executive Board first, so their faces lead the preview.
  const faces = [...members].sort((a, b) => Number(/executive/i.test(b.department)) - Number(/executive/i.test(a.department))).slice(0, 7);

  return (
    <>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
        <Reveal>
          <p className={eyebrow}>Who we are</p>
          <h2 className={h2}>By graduate students, for graduate students</h2>
          <div className="[&>div]:max-w-prose [&>div]:text-[1.0625rem]"><EditorialBody body={body} /></div>
        </Reveal>
        <Reveal as="aside" delay={120} className="self-start border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm lg:sticky lg:top-[calc(var(--header-h,0px)+2rem)]">
          <p className={eyebrow}>Official profile</p>
          <p className="mt-3 leading-relaxed text-slate-700">GSA is a recognized student organization at Drexel University. See our official listing and governing documents.</p>
          <div className="mt-5"><OfficialLink href={href} label={label} /></div>
          <EditorialLinks links={page?.links} />
        </Reveal>
      </div>
      {goals.length > 0 && (
        <section aria-labelledby="goals-title" className="mt-16 md:mt-24">
          <Reveal>
            <p className={eyebrow}>What we do</p>
            <h2 id="goals-title" className={h2}>{heading || "Our goals"}</h2>
          </Reveal>
          <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {goals.map((goal, i) => (
              <Reveal as="li" key={goal} delay={(i % 3) * 90} className="group flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm transition duration-300 ease-out hover:shadow-lg motion-safe:hover:-translate-y-1">
                <span aria-hidden="true" className="font-display flex size-12 items-center justify-center bg-drexel-navy text-2xl leading-none text-drexel-gold transition-colors duration-300 group-hover:bg-drexel-gold group-hover:text-drexel-navy">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="mt-4 text-[1.0625rem] leading-relaxed text-slate-700">{goal}</p>
              </Reveal>
            ))}
          </ol>
        </section>
      )}
      {after.length > 0 && <div className="[&>div]:max-w-prose"><EditorialBody body={after} /></div>}
      {board && members.length > 0 && (
        <Reveal as="section" aria-labelledby="board-title" className="mt-16 md:mt-24">
          <Link href="/board/" className="group relative isolate grid gap-6 overflow-hidden border-t-4 border-drexel-gold bg-drexel-navy p-7 text-white shadow-xl outline-offset-4 focus-visible:outline-3 focus-visible:outline-drexel-blue sm:p-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <span aria-hidden="true" className="absolute -top-24 -right-24 -z-10 size-80 rounded-full border-[28px] border-drexel-gold/10" />
            <span>
              <span className="block text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">Academic year {board.academicYear}</span>
              <span id="board-title" className="font-display mt-3 block text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none uppercase">Meet the board</span>
              <span className="mt-3 block max-w-prose text-slate-200">{members.length} graduate students across {new Set(members.map((m) => m.department)).size} departments. See who they are and what they do.</span>
            </span>
            <span className="flex flex-col items-start gap-5 md:items-end">
              <span className="flex -space-x-3" aria-hidden="true">
                {faces.map((m) => {
                  const src = headshotSrc(m.headshot);
                  return src
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img key={m._key} src={src} alt="" width={56} height={56} loading="lazy" className="size-14 rounded-full object-cover ring-4 ring-drexel-navy" />
                    : <span key={m._key} className="font-display flex size-14 items-center justify-center rounded-full bg-drexel-gold text-lg text-drexel-navy ring-4 ring-drexel-navy">{m.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>;
                })}
                {members.length > faces.length && <span className="flex size-14 items-center justify-center rounded-full bg-white/15 text-sm font-semibold ring-4 ring-drexel-navy">+{members.length - faces.length}</span>}
              </span>
              <span className="inline-flex min-h-12 items-center gap-2 bg-drexel-gold px-6 font-semibold text-drexel-navy transition-colors group-hover:bg-white">Meet the board <span aria-hidden="true">→</span></span>
            </span>
          </Link>
        </Reveal>
      )}
    </>
  );
}

function findLink(links: EditorialLink[] | null | undefined, pattern: RegExp) {
  const match = (links ?? []).find((l) => pattern.test(`${l.label} ${l.url}`));
  return publicUrl(match?.url);
}

/** Used until "E-Board applications" is filled in under Site settings in Studio. */
const EBOARD_FORM_FALLBACK = "https://forms.cloud.microsoft/r/ZNE3FSTmmd";
/** The co-sponsorship and feedback form needs the portal backend; switch it on with NEXT_PUBLIC_REQUESTS_ENABLED=true. */
const REQUESTS_ENABLED = process.env.NEXT_PUBLIC_REQUESTS_ENABLED?.trim() === "true";

const actionIcons = [
  <path key="a" d="M7 3v3m10-3v3M4 9h16M5 5h14v15H5z" />,
  <path key="b" d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a2.5 2.5 0 1 0 0-5M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6m2-6c2.2.4 4 2.6 4 5" />,
  <path key="c" d="m3 13 7-2 4-7 2 1-2 7 6 2v2l-7-1-3 5H8l1-5-6-1z" />,
  <path key="d" d="M4 5h16v11H9l-5 4z" />,
];

function GetInvolved({ page, email, eboard }: { page: Page; email: string; eboard?: { open: boolean | null; url: string | null } | null }) {
  const eboardOpen = eboard?.open ?? true;
  const eboardUrl = publicUrl(eboard?.url) ?? EBOARD_FORM_FALLBACK;
  const actions = [
    { title: "Attend events", text: "Socials, workshops, research showcases and trips all year.", href: "/events/", cta: "See upcoming events" },
    { title: "Join an organization", text: "Find a graduate student organization that fits your field or interests.", href: "/organizations/", cta: "Browse organizations" },
    { title: "Apply for travel funding", text: "Presenting at a conference? Apply for the GSA travel subsidy.", href: findLink(page?.links, /travel/i) ?? "https://drexel.edu/graduatecollege/research-funding/travelsubsidy/", cta: "Travel subsidy details" },
    { title: "Share feedback", text: "Tell us what graduate students need, or pitch an idea.", href: REQUESTS_ENABLED ? "#request-feedback" : `mailto:${email}?subject=${encodeURIComponent("GSA feedback")}`, cta: REQUESTS_ENABLED ? "Send feedback" : "Email GSA" },
  ];
  return (
    <>
      {eboardOpen && (
      <Reveal as="section" aria-labelledby="eboard-title" className="relative isolate overflow-hidden bg-drexel-navy text-white shadow-xl">
          <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-drexel-gold" />
          <div aria-hidden="true" className="absolute -top-24 -right-24 -z-10 size-80 rounded-full border-[28px] border-drexel-gold/15 sm:size-[26rem]" />
          <div aria-hidden="true" className="absolute -right-6 -bottom-32 -z-10 size-64 rounded-full border border-white/10" />
          <div className="grid gap-8 p-7 sm:p-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-center lg:p-14">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">
                <span className="relative flex size-2.5"><span className="absolute inline-flex size-full rounded-full bg-drexel-gold opacity-60 motion-safe:animate-ping" /><span className="relative inline-flex size-2.5 rounded-full bg-drexel-gold" /></span>
                Now accepting applications
              </p>
              <h2 id="eboard-title" className="mt-4 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none text-balance text-white">Join the GSA Executive Board</h2>
              <p className="mt-4 max-w-prose text-[1.0625rem] leading-relaxed text-slate-200">Help plan events, support graduate students and represent your peers.</p>
            </div>
            <div className="flex flex-col items-start gap-3 md:items-end">
              <a href={eboardUrl} target="_blank" rel="noopener noreferrer"
                className="group inline-flex min-h-14 items-center gap-3 bg-drexel-gold px-8 text-lg font-bold text-drexel-navy shadow-lg transition duration-300 ease-out hover:bg-white motion-safe:hover:-translate-y-0.5">
                Apply now <ArrowIcon className="size-5" /><span className="sr-only"> (opens in a new tab)</span>
              </a>
              <span className="text-sm text-slate-300">Opens Microsoft Forms in a new tab</span>
            </div>
          </div>
        </Reveal>
      )}
      <section aria-labelledby="ways-title" className="mt-16 md:mt-24">
        <Reveal>
          <p className={eyebrow}>Ways to take part</p>
          <h2 id="ways-title" className={h2}>Find your way in</h2>
        </Reveal>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {actions.map(({ title, text, href, cta }, i) => {
            const internal = href.startsWith("/");
            const cls = "mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-drexel-blue after:absolute after:inset-0 focus-visible:outline-none after:focus-visible:outline-3 after:focus-visible:outline-offset-2 after:focus-visible:outline-drexel-blue";
            const label = <><span className="underline-grow">{cta}</span><ArrowIcon /></>;
            return (
              <Reveal as="li" key={title} delay={i * 80} className="group relative flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm transition duration-300 ease-out hover:shadow-lg motion-safe:hover:-translate-y-1">
                <span aria-hidden="true" className="flex size-12 items-center justify-center bg-canvas text-drexel-navy transition-colors duration-300 group-hover:bg-drexel-navy group-hover:text-drexel-gold">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" className="size-6">{actionIcons[i]}</svg>
                </span>
                <h3 className="mt-5 text-2xl leading-[1.1] text-balance text-drexel-navy">{title}</h3>
                <p className="mt-3 flex-1 leading-relaxed text-slate-700">{text}</p>
                {internal ? <Link href={href} className={cls}>{label}</Link> : <a href={href} className={cls}>{label}</a>}
              </Reveal>
            );
          })}
        </ul>
      </section>
      {REQUESTS_ENABLED && (
        <section id="request" aria-labelledby="request-title" className="mt-16 scroll-mt-28 md:mt-24">
          <Reveal>
            <p className={eyebrow}>Work with GSA</p>
            <h2 id="request-title" className={h2}>Co-sponsor an event, book the lounge, borrow equipment, or share feedback</h2>
          </Reveal>
          <div className="mt-8 max-w-4xl">
            <RequestForm email={email} />
          </div>
        </section>
      )}
      {(page?.body?.length || page?.links?.length) ? (
        <Reveal className="mt-16 [&>div]:max-w-prose md:mt-24">
          <EditorialBody body={page?.body} />
          <EditorialLinks links={page?.links} />
        </Reveal>
      ) : null}
    </>
  );
}

function Alumni({ page, email }: { page: Page; email: string }) {
  const ways = [
    { title: "Stay in touch", text: "Send us your new email so we can share alumni news and invitations.", href: `mailto:${email}?subject=${encodeURIComponent("GSA alumni: keep me updated")}`, cta: "Email GSA" },
    { title: "Come back and share", text: "Speak at a career panel or workshop and help current graduate students.", href: `mailto:${email}?subject=${encodeURIComponent("GSA alumni: I'd like to speak")}`, cta: "Offer to speak" },
    { title: "Mentor a student", text: "Give an hour a term to a graduate student in your field.", href: `mailto:${email}?subject=${encodeURIComponent("GSA alumni: mentoring")}`, cta: "Become a mentor" },
  ];
  return (
    <>
      {(page?.body?.length || page?.links?.length) ? (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
          <Reveal className="[&>div]:max-w-prose [&>div]:text-[1.0625rem]">
            <p className={eyebrow}>Once a Dragon</p>
            <h2 className={h2}>Always part of the GSA</h2>
            <EditorialBody body={page?.body} />
          </Reveal>
          {page?.links?.length ? (
            <Reveal as="aside" delay={120} className="self-start border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm">
              <p className={eyebrow}>Alumni links</p>
              <EditorialLinks links={page.links} />
            </Reveal>
          ) : null}
        </div>
      ) : null}
      <section aria-labelledby="alumni-ways" className="mt-16 first:mt-0 md:mt-24">
        <Reveal>
          <p className={eyebrow}>Ways to stay involved</p>
          <h2 id="alumni-ways" className={h2}>Keep the connection going</h2>
        </Reveal>
        <ul className="mt-8 grid gap-5 sm:grid-cols-3">
          {ways.map(({ title, text, href, cta }, i) => (
            <Reveal as="li" key={title} delay={i * 80} className="group relative flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm transition duration-300 ease-out hover:shadow-lg motion-safe:hover:-translate-y-1">
              <h3 className="text-2xl leading-[1.1] text-balance text-drexel-navy">{title}</h3>
              <p className="mt-3 flex-1 leading-relaxed text-slate-700">{text}</p>
              <a href={href} className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-drexel-blue after:absolute after:inset-0"><span className="underline-grow">{cta}</span><ArrowIcon /></a>
            </Reveal>
          ))}
        </ul>
      </section>
    </>
  );
}

function SocialGlyph({ label }: { label: string }) {
  const l = label.toLowerCase();
  const common = { "aria-hidden": true, viewBox: "0 0 24 24", className: "size-5", fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;
  if (l.includes("instagram")) return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>;
  if (l.includes("linkedin")) return <svg {...common}><rect x="3" y="3" width="18" height="18" /><path d="M8 10v7M8 7v.01M12 17v-7m0 3a3 3 0 0 1 6 0v4" /></svg>;
  if (l.includes("facebook")) return <svg {...common}><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z" /></svg>;
  return <ExternalIcon className="size-5" />;
}

function Contact({ email, socials, dragonLink }: { email: string; socials?: EditorialLink[] | null; dragonLink: string }) {
  const routes = [
    { topic: "General questions", subject: "General question" },
    { topic: "Events", subject: "Event question" },
    { topic: "Partnerships and co-sponsorships", subject: "Partnership inquiry" },
    { topic: "Website corrections", subject: "Website correction" },
  ];
  const validSocials = (socials ?? []).flatMap((s) => {
    const href = publicUrl(s.url);
    return href && s.label?.trim() ? [{ key: s._key ?? href, label: s.label, href }] : [];
  });

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
      <div className="space-y-12">
        <Reveal as="section" aria-labelledby="email-title" className="relative isolate overflow-hidden border-t-4 border-drexel-gold bg-drexel-navy p-7 text-white shadow-xl sm:p-10">
          <div aria-hidden="true" className="absolute -right-20 -bottom-20 -z-10 size-64 rounded-full border-[24px] border-white/5" />
          <p className="text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">Email the Executive Board</p>
          <h2 id="email-title" className="sr-only">Email the Executive Board</h2>
          <a href={`mailto:${email}`} className="font-display mt-4 block text-[clamp(1.6rem,2vw+1rem,2.5rem)] leading-tight break-all text-white underline decoration-drexel-gold decoration-2 underline-offset-8 transition-colors hover:text-drexel-gold">{email}</a>
          <p className="mt-4 max-w-prose text-slate-200">We usually reply within a few school days. For urgent matters, mention it in the subject line.</p>
          <div className="mt-7"><CopyEmail email={email} /></div>
        </Reveal>
        <section aria-labelledby="routing-title">
          <Reveal>
            <p className={eyebrow}>Start the right conversation</p>
            <h2 id="routing-title" className={h2}>Who to contact</h2>
          </Reveal>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {routes.map(({ topic, subject }, i) => (
              <Reveal as="li" key={topic} delay={i * 70}>
                <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`}
                  className="group flex h-full min-h-20 items-center justify-between gap-4 border border-slate-200 border-l-4 border-l-drexel-gold bg-white px-5 py-4 shadow-sm transition duration-300 ease-out hover:border-slate-300 hover:shadow-md motion-safe:hover:-translate-y-0.5">
                  <span>
                    <span className="block font-semibold text-drexel-navy">{topic}</span>
                    <span className="mt-0.5 block text-sm text-slate-600">Subject: {subject}</span>
                  </span>
                  <span className="flex size-10 shrink-0 items-center justify-center bg-canvas text-drexel-blue transition-colors group-hover:bg-drexel-navy group-hover:text-drexel-gold"><ArrowIcon /></span>
                  <span className="sr-only"> — email {email}</span>
                </a>
              </Reveal>
            ))}
          </ul>
        </section>
      </div>
      <div className="space-y-6 lg:pt-0">
        {validSocials.length > 0 && (
          <Reveal as="section" delay={100} aria-labelledby="social-title" className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm sm:p-7">
            <p className={eyebrow}>Social</p>
            <h2 id="social-title" className="mt-2 text-3xl leading-none text-drexel-navy">Follow GSA</h2>
            <ul className="mt-5 divide-y divide-slate-100">
              {validSocials.map(({ key, label, href }) => (
                <li key={key}>
                  <a href={href} className="group flex min-h-14 items-center gap-4 py-2 font-semibold text-drexel-navy">
                    <span className="flex size-10 items-center justify-center bg-drexel-navy text-drexel-gold transition-transform duration-300 motion-safe:group-hover:scale-110"><SocialGlyph label={label} /></span>
                    <span className="flex-1 underline-grow self-center">{label}</span>
                    <ArrowIcon className="size-4 text-drexel-blue" />
                  </a>
                </li>
              ))}
            </ul>
          </Reveal>
        )}
        <Reveal as="section" delay={180} aria-labelledby="dragonlink-title" className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-6 shadow-sm sm:p-7">
          <p className={eyebrow}>Events &amp; RSVPs</p>
          <h2 id="dragonlink-title" className="mt-2 text-3xl leading-none text-drexel-navy">DragonLink</h2>
          <p className="mt-3 leading-relaxed text-slate-700">Follow GSA on DragonLink to RSVP for events and get updates.</p>
          <div className="mt-5"><OfficialLink href={dragonLink} label="GSA on DragonLink" /></div>
        </Reveal>
      </div>
    </div>
  );
}

/** Square, face-friendly crop of a headshot (2x for sharp screens), or null if unusable. */
function headshotSrc(image: { url: string | null } | null | undefined) {
  const href = publicUrl(image?.url);
  if (!href) return null;
  const u = new URL(href);
  if (u.hostname !== "cdn.sanity.io") return null;
  u.searchParams.set("w", "160");
  u.searchParams.set("h", "160");
  u.searchParams.set("fit", "crop");
  u.searchParams.set("crop", "top");
  u.searchParams.set("auto", "format");
  return u.href;
}


