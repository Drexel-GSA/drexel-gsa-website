import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CmsImage } from "@/components/cms-image";
import { Directory } from "@/components/directory";
import { EditorialBody, EditorialLinks, splitGoals } from "@/components/editorial";
import { BoardRoster } from "@/components/sections/board-roster";
import { CopyEmail } from "@/components/sections/copy-email";
import { ExternalIcon, PageHeader } from "@/components/sections/page-header";
import { getSiteContent, type EditorialLink } from "@/lib/content";
import { publicEmail, publicUrl } from "@/lib/sanity";
import { isSection, officialLinks, sections } from "@/lib/site";

type SectionPageProps = { params: Promise<{ section: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(sections).map((section) => ({ section }));
}

async function resolveSection(params: SectionPageProps["params"]) {
  const { section } = await params;
  if (!isSection(section)) notFound();

  const content = await getSiteContent();
  const page = section === "about" ? content.aboutPage
    : section === "get-involved" ? content.getInvolvedPage
    : null;
  const defaults = sections[section];

  return {
    section, page, content, defaults,
    title: page?.title || defaults.title,
    intro: page?.intro || defaults.description,
  };
}

export async function generateMetadata({ params }: SectionPageProps): Promise<Metadata> {
  const { title, intro } = await resolveSection(params);
  return { title, description: intro };
}

const buttonClass = "inline-flex min-h-11 items-center gap-2 bg-drexel-navy px-5 font-semibold text-white hover:bg-drexel-blue";

function OfficialLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className={buttonClass}>
      {label}
      {href.startsWith("https:") && <ExternalIcon />}
    </a>
  );
}

export default async function SectionPage({ params }: SectionPageProps) {
  const { section, page, content, defaults, title, intro } = await resolveSection(params);
  const email = publicEmail(content.settings?.email, officialLinks.email);

  return (
    <>
      <PageHeader title={title} intro={intro} />
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        {section === "about" && <About page={page} content={content} href={defaults.link.href} label={defaults.link.label} />}
        {section === "resources" && (
          <>
            <OfficialLink href={defaults.link.href} label={defaults.link.label} />
            <Directory entries={content.resources} noun="resources" />
          </>
        )}
        {section === "organizations" && (
          <>
            <OfficialLink href={defaults.link.href} label={defaults.link.label} />
            <Directory entries={content.organizations} noun="organizations" allowAlphabetical />
          </>
        )}
        {section === "get-involved" && <GetInvolved page={page} email={email} />}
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

function About({ page, content, href, label }: { page: Page; content: Content; href: string; label: string }) {
  const { body, heading, goals, after } = splitGoals(page?.body);
  const board = content.settings?.currentBoardTerm;
  const members = board?.members ?? [];
  const departments = Array.from(new Set(members.map((m) => m.department)));
  const order = ["Executive Board"];
  departments.sort((a, b) => (order.includes(b) ? 1 : 0) - (order.includes(a) ? 1 : 0));

  return (
    <>
      <EditorialBody body={body} />
      {goals.length > 0 && (
        <section aria-labelledby="goals-title" className="mt-12">
          <h2 id="goals-title" className="text-4xl text-drexel-navy">{heading || "Our goals"}</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {goals.map((goal, i) => (
              <li key={goal} className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm">
                <span aria-hidden="true" className="font-display block text-5xl leading-none text-drexel-navy">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="mt-3 leading-relaxed text-slate-800">{goal}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
      <EditorialBody body={after} />
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <OfficialLink href={href} label={label} />
      </div>
      <EditorialLinks links={page?.links} />
      {board && members.length > 0 && (
        <section aria-labelledby="board-title" className="mt-14">
          <p className="text-sm font-semibold tracking-widest text-drexel-blue uppercase">Academic year {board.academicYear}</p>
          <h2 id="board-title" className="text-4xl text-drexel-navy">Meet the board</h2>
          <BoardRoster
            departments={departments}
            members={members.map(({ _key, name, role, department, bio, headshot }) => ({
              key: _key, name, role, department, bio,
              photo: headshot ? <CmsImage image={headshot} maxWidth={128} className="size-16 shrink-0 overflow-hidden rounded-full [&_img]:size-16 [&_img]:object-cover" /> : null,
            }))}
          />
        </section>
      )}
    </>
  );
}

function findLink(links: EditorialLink[] | null | undefined, pattern: RegExp) {
  const match = (links ?? []).find((l) => pattern.test(`${l.label} ${l.url}`));
  return publicUrl(match?.url);
}

const EBOARD_FORM = "https://forms.cloud.microsoft/r/ZNE3FSTmmd";

function GetInvolved({ page, email }: { page: Page; email: string }) {
  const actions = [
    { title: "Attend events", text: "Socials, workshops, research showcases and trips all year.", href: "/events/", cta: "See upcoming events" },
    { title: "Join an organization", text: "Find a graduate student organization that fits your field or interests.", href: "/organizations/", cta: "Browse organizations" },
    { title: "Apply for travel funding", text: "Presenting at a conference? Apply for the GSA travel subsidy.", href: findLink(page?.links, /travel/i) ?? "https://drexel.edu/graduatecollege/research-funding/travelsubsidy/", cta: "Travel subsidy details" },
    { title: "Share feedback", text: "Tell us what graduate students need, or pitch an idea.", href: `mailto:${email}?subject=${encodeURIComponent("GSA feedback")}`, cta: "Email GSA" },
  ];
  return (
    <>
      <section aria-labelledby="eboard-title" className="mb-8 flex flex-col gap-4 border-t-4 border-drexel-gold bg-drexel-navy p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-drexel-gold">Now accepting applications</p>
          <h2 id="eboard-title" className="mt-1 text-3xl text-white">Join the GSA E-Board</h2>
          <p className="mt-2 max-w-2xl text-slate-200">Help plan events, support graduate students and represent your peers. Fill out the short application form to be considered.</p>
        </div>
        <a href={EBOARD_FORM} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-2 bg-drexel-gold px-6 py-3 font-semibold text-drexel-navy hover:bg-white">
          Apply now <span aria-hidden="true">→</span><span className="sr-only"> (opens in a new tab)</span>
        </a>
      </section>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {actions.map(({ title, text, href, cta }, i) => {
          const internal = href.startsWith("/");
          const label = <>{cta} <span aria-hidden="true">→</span></>;
          return (
            <li key={title} className="relative flex flex-col border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm hover:shadow-md">
              <span aria-hidden="true" className="font-display text-4xl leading-none text-drexel-navy">{String(i + 1).padStart(2, "0")}</span>
              <h2 className="mt-3 text-2xl text-drexel-navy">{title}</h2>
              <p className="mt-2 flex-1 leading-relaxed text-slate-700">{text}</p>
              {internal
                ? <Link href={href} className="mt-4 inline-flex min-h-11 items-center gap-1 font-semibold text-drexel-blue underline after:absolute after:inset-0">{label}</Link>
                : <a href={href} className="mt-4 inline-flex min-h-11 items-center gap-1 font-semibold text-drexel-blue underline after:absolute after:inset-0">{label}</a>}
            </li>
          );
        })}
      </ul>
      <EditorialBody body={page?.body} />
      <EditorialLinks links={page?.links} />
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
    <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
      <div className="space-y-8">
        <section aria-labelledby="email-title" className="border-t-4 border-drexel-gold bg-drexel-navy p-6 text-white shadow-sm sm:p-8">
          <h2 id="email-title" className="text-2xl text-white">Email the Executive Board</h2>
          <a href={`mailto:${email}`} className="mt-3 inline-flex min-h-11 items-center text-2xl font-semibold break-all underline sm:text-3xl">{email}</a>
          <div className="mt-4"><CopyEmail email={email} /></div>
        </section>
        <section aria-labelledby="routing-title">
          <h2 id="routing-title" className="text-3xl text-drexel-navy">Who to contact</h2>
          <ul className="mt-4 divide-y divide-slate-200 border border-slate-200 border-l-4 border-l-drexel-gold bg-white shadow-sm">
            {routes.map(({ topic, subject }) => (
              <li key={topic} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <span className="font-semibold text-drexel-navy">{topic}</span>
                <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`} className="inline-flex min-h-11 items-center font-semibold text-drexel-blue underline">
                  Email {email}<span className="sr-only"> about {topic.toLowerCase()}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="space-y-8">
        {validSocials.length > 0 && (
          <section aria-labelledby="social-title">
            <h2 id="social-title" className="text-3xl text-drexel-navy">Follow GSA</h2>
            <ul className="mt-4 space-y-2">
              {validSocials.map(({ key, label, href }) => (
                <li key={key}>
                  <a href={href} className="flex min-h-11 items-center gap-3 border border-slate-200 bg-white px-4 py-2 font-semibold text-drexel-navy shadow-sm hover:border-drexel-navy">
                    <span className="flex size-9 items-center justify-center bg-drexel-navy text-drexel-gold"><SocialGlyph label={label} /></span>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="dragonlink-title" className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm">
          <h2 id="dragonlink-title" className="text-2xl text-drexel-navy">DragonLink</h2>
          <p className="mt-2 text-slate-700">Follow GSA on DragonLink to RSVP for events and get updates.</p>
          <div className="mt-4"><OfficialLink href={dragonLink} label="GSA on DragonLink" /></div>
        </section>
      </div>
    </div>
  );
}
