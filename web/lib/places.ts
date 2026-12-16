import { getPublicSanityClient, publicUrl } from "@/lib/sanity";
import { getPublishedEvents } from "@/lib/events";

export type PlaceCategory = "gsa" | "resource" | "venue";
export type Place = {
  id: string;
  name: string;
  category: PlaceCategory;
  lat: number;
  lng: number;
  address: string | null;
  description: string | null;
  link: string | null;
  aliases: string[];
};
export type MapEvent = {
  id: string;
  title: string;
  href: string;
  startsAt: string | null;
  endsAt: string | null;
  venue: string;
  placeId: string;
};

/**
 * Starter places. Addresses checked on drexel.edu pages; coordinates from OpenStreetMap.
 * A Studio "Campus map place" with the same name replaces the starter entry.
 */
const seed: Place[] = [
  { id: "seed-lounge", name: "Graduate Student Lounge", category: "gsa", lat: 39.954533, lng: -75.186565, address: "Main Building, Room 010A, 3141 Chestnut St", description: "Study and hang-out space for graduate students.", link: null, aliases: ["grad lounge", "graduate lounge", "010a"] },
  { id: "seed-gradcollege", name: "Graduate College", category: "resource", lat: 39.954533, lng: -75.186565, address: "Main Building, Suite 301, 3141 Chestnut St", description: "Graduate policies, funding and student support.", link: null, aliases: ["main building"] },
  { id: "seed-isss", name: "International Students & Scholars Services", category: "resource", lat: 39.954533, lng: -75.186565, address: "Main Building, Suite 222, 3141 Chestnut St", description: "Visa, immigration and support for international students.", link: null, aliases: ["isss"] },
  { id: "seed-creese", name: "Creese Student Center", category: "venue", lat: 39.953477, lng: -75.188261, address: "3210 Chestnut St", description: "Event rooms, dining and student services.", link: null, aliases: ["creese", "behrakis", "macalister"] },
  { id: "seed-counseling", name: "Counseling Center", category: "resource", lat: 39.953477, lng: -75.188261, address: "Creese Student Center, Room 201, 3210 Chestnut St", description: "Free, confidential counseling. Crisis line 215.416.3337.", link: null, aliases: [] },
  { id: "seed-health", name: "Student Health Center", category: "resource", lat: 39.956239, lng: -75.191772, address: "3401 Market St, Suite 105B (enter on 34th St)", description: "Primary care for enrolled students.", link: null, aliases: [] },
  { id: "seed-writing", name: "Drexel Writing Center", category: "resource", lat: 39.95505, lng: -75.189462, address: "Korman Center, Room 100, 15 S 33rd St", description: "Help with papers, theses and dissertations.", link: null, aliases: ["korman"] },
  { id: "seed-library", name: "W. W. Hagerty Library", category: "resource", lat: 39.955137, lng: -75.190006, address: "3300 Market St", description: "Main library, study rooms and research help.", link: null, aliases: ["hagerty", "library"] },
  { id: "seed-lebow", name: "Gerri C. LeBow Hall", category: "venue", lat: 39.955096, lng: -75.187876, address: "3220 Market St", description: "Business school building with event spaces.", link: null, aliases: ["lebow"] },
  { id: "seed-rec", name: "Recreation Center", category: "resource", lat: 39.955986, lng: -75.189886, address: "3301 Market St", description: "Gym, pool and fitness classes.", link: null, aliases: ["rec center", "recreation center"] },
  { id: "seed-steinbright", name: "Steinbright Career Development Center", category: "resource", lat: 39.957819, lng: -75.187993, address: "3201 Arch St, Suite 110", description: "Career advising and job search help.", link: null, aliases: ["steinbright"] },
  { id: "seed-safety", name: "Public Safety Headquarters", category: "resource", lat: 39.957577, lng: -75.188169, address: "3219 Arch St", description: "Drexel Public Safety: 215.895.2222. Emergencies: 911.", link: null, aliases: ["public safety"] },
];

type Raw = { _id: string; name?: string; category?: PlaceCategory; location?: { lat?: number; lng?: number }; address?: string; description?: string; link?: string; aliases?: string[] };

export async function getPlaces(): Promise<Place[]> {
  const client = getPublicSanityClient();
  const raw = client
    ? await client.fetch<Raw[]>(`*[_type == "place" && !(_id in path("drafts.**"))]{_id, name, category, location, address, description, link, aliases}`, {}, { cache: "force-cache" })
    : [];
  const cms: Place[] = raw.flatMap((r) =>
    r.name?.trim() && Number.isFinite(r.location?.lat) && Number.isFinite(r.location?.lng)
      ? [{
          id: r._id, name: r.name.trim(), category: r.category ?? "resource",
          lat: r.location!.lat!, lng: r.location!.lng!, address: r.address?.trim() || null,
          description: r.description?.trim() || null, link: publicUrl(r.link) ?? null,
          aliases: (r.aliases ?? []).map((a) => a.trim()).filter(Boolean),
        }]
      : [],
  );
  const names = new Set(cms.map((p) => p.name.toLowerCase()));
  return [...cms, ...seed.filter((p) => !names.has(p.name.toLowerCase()))];
}

function matchPlace(venue: string, places: Place[]) {
  const v = venue.toLowerCase();
  // Longest key wins, so "Creese Student Center" beats "creese".
  let best: { id: string; len: number } | null = null;
  for (const p of places) {
    for (const key of [p.name, ...p.aliases]) {
      const k = key.toLowerCase();
      if (k.length >= 3 && v.includes(k) && (!best || k.length > best.len)) best = { id: p.id, len: k.length };
    }
  }
  return best?.id ?? null;
}

/** Every non-canceled event date whose venue matches a place. The page hides past ones by the visitor's clock. */
export async function getMapEvents(places: Place[]): Promise<MapEvent[]> {
  const { items } = await getPublishedEvents();
  return items.flatMap((e) => {
    if (e.status === "canceled" || !e.venue?.trim()) return [];
    const placeId = matchPlace(e.venue, places);
    if (!placeId) return [];
    const anchor = "anchor" in e && e.anchor ? `#${e.anchor}` : "";
    return [{ id: `${e.slug}-${e.startsAt ?? ""}`, title: e.title, href: `/events/${e.slug}/${anchor}`, startsAt: e.startsAt ?? null, endsAt: e.endsAt ?? null, venue: e.venue.trim(), placeId }];
  });
}
