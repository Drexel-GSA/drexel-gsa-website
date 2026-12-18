import type { ReactNode } from "react";
import { PageHeader } from "@/components/sections/page-header";

export function LegalPage({ title, intro, updated, children }: { title: string; intro: string; updated: string; children: ReactNode }) {
  return (
    <>
      <PageHeader eyebrow="Policies" title={title} intro={intro} />
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-sm text-slate-500">Last updated {updated}</p>
        <div className="mt-6 space-y-5 text-lg leading-relaxed text-slate-800 [&_a]:font-semibold [&_a]:text-drexel-blue [&_a]:underline [&_h2]:pt-4 [&_h2]:text-2xl [&_h2]:text-drexel-navy [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
          {children}
        </div>
      </section>
    </>
  );
}
