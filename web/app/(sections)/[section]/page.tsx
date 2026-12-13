import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CmsImage } from "@/components/cms-image";
import { Directory } from "@/components/directory";
import { EditorialBody, EditorialLinks } from "@/components/editorial";
import { getSiteContent } from "@/lib/content";
import { publicEmail } from "@/lib/sanity";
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

export default async function SectionPage({ params }: SectionPageProps) {
  const { section, page, content, defaults, title, intro } = await resolveSection(params);
  const email = publicEmail(content.settings?.email, officialLinks.email);
  const link = section === "contact" || section === "get-involved"
    ? { label: section === "contact" ? email : "Email GSA", href: `mailto:${email}` }
    : defaults.link;
  const board = section === "about" ? content.settings?.currentBoardTerm : null;
  const departments = Map.groupBy(board?.members ?? [], ({ department }) => department);

  return (
    <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      <p className="mt-4 max-w-2xl leading-relaxed">{intro}</p>
      <EditorialBody body={page?.body} />
      <a href={link.href} className="mt-4 inline-flex min-h-11 items-center font-semibold underline">
        {link.label}
      </a>
      <EditorialLinks links={section === "contact" ? content.settings?.socialLinks : page?.links} />
      {board && departments.size > 0 && (
        <section aria-labelledby="board-title" className="mt-8">
          <h2 id="board-title" className="text-2xl font-bold">{board.academicYear} Executive Board</h2>
          {Array.from(departments, ([department, members]) => (
            <section key={department} className="mt-6">
              <h3 className="text-xl font-semibold">{department}</h3>
              <ul className="mt-3 grid gap-4 md:grid-cols-2">
                {members.map(({ _key, name, role, bio, headshot }) => (
                  <li key={_key} className="rounded-xl border border-slate-200 bg-white p-5">
                    <CmsImage image={headshot} maxWidth={160} className="mb-3" />
                    <p className="text-lg font-semibold">{name}</p>
                    <p>{role}</p>
                    {bio && <p className="mt-2">{bio}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      )}
      {section === "resources" && <Directory entries={content.resources} />}
      {section === "organizations" && <Directory entries={content.organizations} />}
    </section>
  );
}
