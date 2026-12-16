import type { Metadata } from "next";
import { CampusMap } from "@/components/map/campus-map";
import { PageHeader } from "@/components/sections/page-header";
import { BUILT_AT } from "@/lib/build-time";
import { getMapEvents, getPlaces } from "@/lib/places";
import { DEFAULT_OG_IMAGE } from "@/lib/seo";

export const dynamic = "force-static";

const description = "Find GSA spots, student resources and this term's event locations on Drexel's University City campus.";
export const metadata: Metadata = {
  title: "Campus map",
  description,
  alternates: { canonical: "/map/" },
  openGraph: { title: "Campus map | Drexel GSA", description, url: "/map/", images: [DEFAULT_OG_IMAGE] },
};

export default async function MapPage() {
  const places = await getPlaces();
  const events = await getMapEvents(places);
  return (
    <>
      <PageHeader eyebrow="Campus map" title="Find your way around" intro={description} />
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <CampusMap places={places} events={events} builtAt={BUILT_AT} />
      </section>
    </>
  );
}
