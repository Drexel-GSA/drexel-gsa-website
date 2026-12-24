import type { Metadata } from "next";
import { getSiteContent } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";
import { CampusMap } from "@/components/campus-map/campus-map";
import { PageHeader } from "@/components/sections/page-header";
import { campusMapData } from "@/lib/campus-map";
import { officialLinks } from "@/lib/site";

export const dynamic = "force-static";

const description = "Where graduate students find free food, printing, study space, health care and more on Drexel’s University City campus.";
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  return buildMetadata(seo, { path: "/campus-map/", title: "Campus Map", description: description });
}

export default function CampusMapPage() {
  const data = campusMapData();
  const services = data.places.reduce((n, p) => n + p.services.length, 0);
  return (
    <>
      <PageHeader
        title="Campus Map"
        eyebrow="From the GSA Field Guide"
        intro={description}
        stats={[{ value: String(services), label: "Services" }, { value: String(data.places.length), label: "Places" }]}
      />
      <div className="mx-auto w-full max-w-7xl px-5 py-12 sm:px-8 md:py-16">
        <CampusMap data={data} />
        <p className="mt-8 max-w-prose text-sm text-slate-600">
          Something missing or out of date? Email <a className="font-semibold text-drexel-blue underline underline-offset-2" href={`mailto:${officialLinks.email}`}>{officialLinks.email}</a>.
          Hours and rooms change, so check the linked Drexel page before you go.
        </p>
      </div>
    </>
  );
}


