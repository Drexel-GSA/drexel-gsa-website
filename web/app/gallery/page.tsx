import type { Metadata } from "next";
import { getSiteContent } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";
import { AlbumBrowser } from "@/components/gallery/album-browser";
import { Slideshow } from "@/components/gallery/slideshow";
import { Reveal } from "@/components/motion/reveal";
import { PageHeader } from "@/components/sections/page-header";
import { getAlbums } from "@/lib/gallery";

export const dynamic = "force-static";

const description = "Photos from GSA socials, workshops, pop-ups and trips: highlights and full event albums.";
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  return buildMetadata(seo, { path: "/gallery/", title: "Gallery", description: description });
}

export default async function GalleryPage() {
  const albums = await getAlbums();
  const photoCount = albums.reduce((n, a) => n + a.photos.length, 0);

  // Highlights: up to two landscape photos from each of the eight newest albums.
  const highlights = albums.slice(0, 8).flatMap((a) =>
    a.photos
      .filter((p) => p.w >= p.h)
      .slice(0, 2)
      .map((p) => ({ src: p.full, alt: p.alt, title: a.title, subtitle: a.dateLabel || a.year, href: a.href })),
  );

  return (
    <>
      <PageHeader
        title="Gallery"
        eyebrow="Life at GSA"
        intro="Moments from GSA events across the year. Open any album for a full-screen slideshow."
        stats={[
          { value: String(albums.length), label: "Event albums" },
          { value: String(photoCount), label: "Photos" },
        ]}
      />

      <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 md:py-24">
        {albums.length === 0 ? (
          <p className="border border-slate-200 bg-white p-8 text-lg">
            Photos will appear here after events. Follow GSA on Instagram for the latest.
          </p>
        ) : (
          <>
            {highlights.length > 0 && (
              <Reveal as="section" aria-labelledby="highlights-title">
                <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">Highlights</p>
                <h2 id="highlights-title" className="mt-2 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none">Recent moments</h2>
                <Slideshow slides={highlights} label="Recent GSA event highlights" className="mt-8 aspect-[4/3] shadow-lg sm:aspect-[16/9]" />
              </Reveal>
            )}

            <section aria-labelledby="albums-title" className="mt-20">
              <p className="text-xs font-bold tracking-[0.18em] text-drexel-blue uppercase">Albums</p>
              <h2 id="albums-title" className="mt-2 mb-8 text-[clamp(2rem,2.5vw+1rem,3rem)] leading-none">Every event, every photo</h2>
              <AlbumBrowser albums={albums} />
            </section>
          </>
        )}
      </div>
    </>
  );
}

