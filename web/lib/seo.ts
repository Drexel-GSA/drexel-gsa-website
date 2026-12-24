import type { Metadata } from "next";
import type { SeoFields, SeoSettings } from "./content";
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


// ---- Editable search settings (Studio and portal: "Search & sharing") -------------------------------


/**
 * Whether search engines may list the site. SITE_INDEXABLE in Cloudflare overrides the Studio switch:
 * "false" always hides, "true" always allows; otherwise the "Show the website in Google" switch decides.
 */
export function isIndexable(seo: SeoSettings | null | undefined): boolean {
  const env = process.env.SITE_INDEXABLE?.trim();
  if (env === "false") return false;
  if (env === "true") return true;
  return seo?.allowIndexing === true;
}

export const siteNameOf = (seo: SeoSettings | null | undefined) => seo?.siteName?.trim() || SITE_NAME;
export const titleSuffixOf = (seo: SeoSettings | null | undefined) => (seo?.titleSuffix ?? "| Drexel GSA").trim();
const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim() || null;

/** The page's own overrides win, then the settings' entry for this path. */
export function seoFor(seo: SeoSettings | null | undefined, path: string, own?: SeoFields | null): SeoFields {
  const listed = seo?.pages?.find((p) => p.path === path) ?? null;
  return {
    title: clean(own?.title) ?? clean(listed?.title),
    description: clean(own?.description) ?? clean(listed?.description),
    image: own?.image?.url ? own.image : listed?.image?.url ? listed.image : null,
    noindex: Boolean(own?.noindex || listed?.noindex),
  };
}

/** Full metadata for a page: title, description, canonical address, robots and share preview. */
export function buildMetadata(
  seo: SeoSettings | null | undefined,
  page: { path: string; title: string; description?: string | null; image?: { url: string; width?: number; height?: number; alt?: string } | null; own?: SeoFields | null; type?: "website" | "article" },
): Metadata {
  const o = seoFor(seo, page.path, page.own);
  const suffix = titleSuffixOf(seo);
  const full = o.title ?? (suffix ? `${page.title} ${suffix}` : page.title);
  const description = o.description ?? clean(page.description) ?? clean(seo?.defaultDescription) ?? DEFAULT_DESCRIPTION;
  const image = previewImage(o.image?.url, page.title) ?? page.image ?? previewImage(seo?.shareImage?.url, siteNameOf(seo)) ?? DEFAULT_OG_IMAGE;
  const index = isIndexable(seo) && !o.noindex;
  return {
    title: o.title ? { absolute: o.title } : page.title,
    description,
    alternates: { canonical: page.path },
    robots: index ? { index: true, follow: true } : { index: false, follow: isIndexable(seo) },
    openGraph: { type: page.type ?? "website", siteName: siteNameOf(seo), title: full, description, url: page.path, images: [image] },
    twitter: { card: "summary_large_image", title: full, description, images: [image.url] },
  };
}

/** schema.org Organization and WebSite data: helps Google show the right name ("Drexel GSA") and logo. */
export function siteJsonLd(seo: SeoSettings | null | undefined, extra: { email?: string | null; socials?: string[] }) {
  const name = siteNameOf(seo);
  const alt = (seo?.alternateNames ?? []).map((n) => n.trim()).filter(Boolean);
  const org = seo?.organization;
  const logo = org?.logo?.url ?? `${SITE_URL}/gsa-seal.png`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name,
      ...(alt.length ? { alternateName: alt } : {}),
      url: `${SITE_URL}/`,
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name,
      ...(org?.legalName ? { legalName: org.legalName } : {}),
      ...(alt.length ? { alternateName: alt } : {}),
      url: `${SITE_URL}/`,
      logo,
      ...(org?.description ? { description: org.description } : {}),
      ...(extra.email ? { email: extra.email } : {}),
      ...(org?.address ? { address: { "@type": "PostalAddress", streetAddress: org.address, addressLocality: "Philadelphia", addressRegion: "PA", addressCountry: "US" } } : {}),
      parentOrganization: { "@type": "CollegeOrUniversity", name: "Drexel University", url: "https://drexel.edu" },
      ...(extra.socials?.length ? { sameAs: extra.socials } : {}),
    },
  ];
}

/** Safe JSON for a <script type="application/ld+json"> tag. */
export const jsonLdString = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
