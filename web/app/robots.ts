import type { MetadataRoute } from "next";
import { getSeoSettingsCached } from "@/lib/content";
import { SITE_URL, isIndexable } from "@/lib/seo";

export const dynamic = "force-static";

/** Hidden from search engines until "Show the website in Google" is on (Studio → Search & sharing). */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const seo = await getSeoSettingsCached();
  return isIndexable(seo)
    ? { rules: [{ userAgent: "*", allow: "/", disallow: ["/portal/", "/api/"] }], sitemap: `${SITE_URL}/sitemap.xml`, host: SITE_URL }
    : { rules: { userAgent: "*", disallow: "/" } };
}
