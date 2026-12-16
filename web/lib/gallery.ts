import { cmsGalleryUrls } from "@/components/cms-image";
import { easternDay, getPublishedEvents, isSeries, occurrenceOf, type Event } from "@/lib/events";

export type GalleryPhoto = { src: string; full: string; alt: string; w: number; h: number; credit?: string | null };
export type Album = {
  id: string;
  title: string;
  href: string;
  startsAt: string | null;
  dateLabel: string;
  year: string; // academic year, e.g. "2025–26"
  category: string | null;
  photos: GalleryPhoto[];
};

const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" });

/** Academic year a date falls in (Sept–Aug), e.g. 2025-10-16 → "2025–26". */
export function academicYear(iso?: string | null) {
  const day = easternDay(iso);
  if (!day) return "Undated";
  const [y, m] = day.split("-").map(Number);
  const start = m >= 9 ? y : y - 1;
  return `${start}–${String((start + 1) % 100).padStart(2, "0")}`;
}

function toAlbum(e: Event, id: string, href: string): Album | null {
  const photos = (e.gallery ?? []).flatMap((p) => {
    const urls = cmsGalleryUrls(p, 600);
    return urls ? [{ ...urls, credit: p.credit ?? null }] : [];
  });
  if (!photos.length) return null;
  const t = e.startsAt ? Date.parse(e.startsAt) : NaN;
  return {
    id,
    title: e.title,
    href,
    startsAt: e.startsAt ?? null,
    dateLabel: Number.isFinite(t) ? fmt.format(t) : "",
    year: academicYear(e.startsAt),
    category: e.category ?? null,
    photos,
  };
}

/** Every event (and every date of a repeating event) that has photos, newest first. */
export async function getAlbums(): Promise<Album[]> {
  const { docs } = await getPublishedEvents();
  const albums = docs.flatMap((doc) => {
    if (!isSeries(doc)) {
      const a = toAlbum(doc, doc.slug, `/events/${doc.slug}/#photos`);
      return a ? [a] : [];
    }
    return doc.dates!.flatMap((d) => {
      const o = occurrenceOf(doc, d);
      const a = toAlbum(o, `${doc.slug}-${d._key}`, `/events/${doc.slug}/#photos-${o.anchor}`);
      return a ? [a] : [];
    });
  });
  return albums.sort((a, b) => (b.startsAt ?? "").localeCompare(a.startsAt ?? ""));
}
