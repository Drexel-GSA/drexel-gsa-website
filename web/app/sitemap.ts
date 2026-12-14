import type { MetadataRoute } from "next";
import { BUILT_AT } from "@/lib/build-time";
import { getPublishedEvents } from "@/lib/events";
import { SITE_URL } from "@/lib/seo";
import { sections } from "@/lib/site";

export const dynamic = "force-static";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { docs, source } = await getPublishedEvents();
  const lastModified = new Date(BUILT_AT);
  const pages = ["/", "/events/", ...Object.keys(sections).map((s) => `/${s}/`)];
  const events = source === "sanity" ? docs.map((e) => `/events/${e.slug}/`) : [];
  return [...pages, ...events].map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified,
    changeFrequency: path.startsWith("/events") ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/events/" ? 0.9 : 0.6,
  }));
}
