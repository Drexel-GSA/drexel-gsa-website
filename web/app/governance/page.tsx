import { PortableText, type PortableTextComponents } from "@portabletext/react";
import { getSiteContent } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { DocReader, type ReaderArticle } from "@/components/governance/doc-reader";
import { PageHeader } from "@/components/sections/page-header";
import { getGoverningDocs, toArticles } from "@/lib/governance";
import { publicUrl } from "@/lib/sanity";

export const dynamic = "force-static";

const description = "The GSA Constitution and Bylaws: how the Senate, Executive Board and elections work.";
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  return buildMetadata(seo, { path: "/governance/", title: "Constitution & bylaws", description: description });
}

const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => <p>{children}</p>,
    h3: ({ children, value }) => <h3 id={value._key} className="pt-2 text-xl font-bold text-drexel-navy">{children}</h3>,
  },
  list: {
    bullet: ({ children }) => <ul className="list-disc space-y-1 pl-6">{children}</ul>,
    number: ({ children }) => <ol className="list-decimal space-y-1 pl-6">{children}</ol>,
  },
  marks: {
    link: ({ value, children }) => {
      const href = publicUrl(value?.href);
      return href ? <a href={href} className="font-semibold underline">{children}</a> : <>{children}</>;
    },
  },
};

const day = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
const fmt = (d?: string | null) => (d && Number.isFinite(Date.parse(d)) ? day.format(Date.parse(d)) : null);

export default async function GovernancePage() {
  const docs = await getGoverningDocs();
  const articles: ReaderArticle[] = docs.flatMap((d) =>
    toArticles(d).map((a) => ({ id: a.id, title: a.title, text: a.text, sections: a.sections, doc: d._id, node: <PortableText value={a.blocks} components={components} /> })),
  );

  return (
    <>
      <PageHeader eyebrow="Governance" title="Constitution & bylaws" intro={description} />
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {docs.length === 0 ? (
          <div className="max-w-2xl rounded-2xl border border-dashed border-slate-300 bg-white p-8">
            <h2 className="text-2xl text-drexel-navy">Coming soon</h2>
            <p className="mt-3 text-slate-700">The current constitution and bylaws are being added. Need a copy now? Email the GSA and we will send it.</p>
          </div>
        ) : (
          <>
            <ul className="mb-10 grid gap-4 sm:grid-cols-2 print:hidden">
              {docs.map((d) => (
                <li key={d._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-drexel-blue">{d.kind}</p>
                  <h2 className="mt-1 text-2xl text-drexel-navy">{d.title}</h2>
                  {d.summary && <p className="mt-2 text-slate-700">{d.summary}</p>}
                  <p className="mt-3 text-sm text-slate-600">
                    {[fmt(d.adoptedOn) && `Adopted ${fmt(d.adoptedOn)}`, fmt(d.amendedOn) && `Last amended ${fmt(d.amendedOn)}`].filter(Boolean).join(" · ")}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
                    {d.body?.length ? <a href={`#${d._id}`} className="text-drexel-blue underline">Read online</a> : null}
                    {publicUrl(d.pdfUrl) && <a href={publicUrl(d.pdfUrl)!} className="text-drexel-blue underline" download>Download PDF</a>}
                  </div>
                </li>
              ))}
            </ul>
            {articles.length > 0 && <DocReader articles={articles} docs={docs.filter((d) => d.body?.length).map((d) => ({ id: d._id, title: d.title }))} />}
          </>
        )}
      </section>
    </>
  );
}

