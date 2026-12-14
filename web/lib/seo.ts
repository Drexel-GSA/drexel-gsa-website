/**
 * Search-engine settings. Two Cloudflare Pages environment variables control them:
 *   SITE_URL        public address, used for canonical links, link previews and the sitemap
 *   SITE_INDEXABLE  "true" lets search engines index the site (launch). Anything else keeps it hidden.
 */
export const SITE_URL = (process.env.SITE_URL?.trim() || "https://drexelgsa.pages.dev").replace(/\/+$/, "");
export const INDEXABLE = process.env.SITE_INDEXABLE?.trim() === "true";
export const SITE_NAME = "Drexel Graduate Student Association";
export const DEFAULT_DESCRIPTION = "Events, resources, and ways to get involved with Drexel’s Graduate Student Association.";
export const DEFAULT_OG_IMAGE = { url: "/og-default.png", width: 1200, height: 630, alt: "Drexel University Graduate Student Association" };

/** A Sanity image cropped for link previews (1200×630), or null. */
export function previewImage(url?: string | null, alt?: string | null) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname !== "cdn.sanity.io") return null;
    u.searchParams.set("w", "1200");
    u.searchParams.set("h", "630");
    u.searchParams.set("fit", "crop");
    u.searchParams.set("auto", "format");
    return { url: u.href, width: 1200, height: 630, alt: alt ?? "" };
  } catch {
    return null;
  }
}
