import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/sections/page-header";
import { SponsoredAwards } from "@/components/sections/sponsored-awards";
import { getSiteContent } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";

const title = "Sponsored organization awards";
const intro = "How the GSA funds graduate student organizations each year: every organization's tier and award.";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  return buildMetadata(seo, { path: "/sponsored-awards/", title, description: intro });
}

export default function SponsoredAwardsPage() {
  return (
    <>
      <PageHeader title={title} intro={intro} />
      <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 md:py-24">
        <SponsoredAwards />
        <p className="mt-12 max-w-prose text-slate-700">
          Tiers set the most an organization can receive. Want funding for your organization? See{" "}
          <Link href="/organizations/" className="font-semibold text-drexel-blue underline underline-offset-4">graduate student organizations</Link> or{" "}
          <Link href="/contact/" className="font-semibold text-drexel-blue underline underline-offset-4">contact the GSA</Link>.
        </p>
      </div>
    </>
  );
}
