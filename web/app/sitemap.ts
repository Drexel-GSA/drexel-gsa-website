import type { MetadataRoute } from "next";
import { BUILT_AT } from "@/lib/build-time";
import { getPublicSanityClient } from "@/lib/sanity";
import { SITE_URL, isIndexable, seoFor } from "@/lib/seo";
import { getSeoSettingsCached } from "@/lib/content";
import { optionalSections, sections } from "@/lib/site";

export const dynamic = "force-static";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // A static route may not use an uncached ("no-store") request, so the sitemap reads
  // event addresses with its own cached request at build time.
  const client = getPublicSanityClient();
  const seo = await getSeoSettingsCached();
  if (!isIndexable(seo)) return [];
  // Pages and events marked "Hide this page from search engines" are left out.
  const slugs = client
    ? await client.fetch<string[]>(`*[_type == "event" && defined(slug.current) && seo.noindex != true].slug.current`, {}, { cache: "force-cache" })
    : [];
  const hiddenPages = client
    ? await client.fetch<string[]>(`*[_type == "page" && seo.noindex == true]._id`, {}, { cache: "force-cache" })
    : [];
  const alumniOn = client
    ? await client.fetch<boolean | null>(`*[_type == "page" && _id == "alumniPage"][0].enabled`, {}, { cache: "force-cache" })
    : false;
  const off = new Set<string>(alumniOn ? [] : optionalSections);
  const lastModified = new Date(BUILT_AT);
  const pages = ["/", "/events/", "/gallery/", "/campus-map/", "/governance/", "/privacy/", "/terms/", "/sponsored-awards/", "/board/", ...Object.keys(sections).filter((s) => !off.has(s)).map((s) => `/${s}/`)];
  const events = [...new Set(slugs)].filter((s) => slugPattern.test(s)).sort().map((s) => `/events/${s}/`);
  const hidden = new Set([...hiddenPages.map((id) => (id === "aboutPage" ? "/about/" : id === "getInvolvedPage" ? "/get-involved/" : id === "alumniPage" ? "/alumni/" : "")), ...pages.filter((p) => seoFor(seo, p).noindex)]);
  return [...pages, ...events].filter((p) => !hidden.has(p)).map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified,
    changeFrequency: path.startsWith("/events") ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/events/" ? 0.9 : 0.6,
  }));
}

