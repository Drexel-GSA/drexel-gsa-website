import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/chrome/site-footer";
import { getSiteContent } from "@/lib/content";
import { publicEmail, publicUrl } from "@/lib/sanity";
import { officialLinks } from "@/lib/site";
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, SITE_URL, isIndexable, jsonLdString, previewImage, siteJsonLd, siteNameOf, titleSuffixOf } from "@/lib/seo";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "./globals.css";
import { SiteNav } from "./site-nav";
import { PublicChrome } from "./public-chrome";
import { AskWidget } from "@/components/chat/ask-widget";
import { Analytics } from "@/components/analytics";

const ICONS: Metadata["icons"] = {
  icon: [
    { url: "/favicon.ico", sizes: "any" },
    { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
    { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
  ],
  apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
};

/** Site-wide defaults. Editable in Studio or the portal: Website → Search & sharing. */
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  const name = siteNameOf(seo);
  const suffix = titleSuffixOf(seo);
  const description = seo?.defaultDescription?.trim() || DEFAULT_DESCRIPTION;
  const image = previewImage(seo?.shareImage?.url, name) ?? DEFAULT_OG_IMAGE;
  const index = isIndexable(seo);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: name, template: suffix ? `%s ${suffix}` : "%s" },
    description,
    applicationName: name,
    robots: index ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: { type: "website", siteName: name, locale: "en_US", url: "/", title: name, description, images: [image] },
    twitter: { card: "summary_large_image", title: name, description, images: [image.url] },
    alternates: { canonical: "/" },
    icons: ICONS,
    manifest: "/site.webmanifest",
    verification: {
      ...(seo?.googleVerification?.trim() ? { google: seo.googleVerification.trim() } : {}),
      ...(seo?.bingVerification?.trim() ? { other: { "msvalidate.01": seo.bingVerification.trim() } } : {}),
    },
  };
}


export const dynamic = "force-static";

const CHAT_MODE = process.env.CHAT_ENABLED?.trim() ?? "";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { settings, seo, alumniPage } = await getSiteContent();
  const dragonLink = publicUrl(settings?.dragonLinkUrl) ?? officialLinks.dragonLink;
  const email = publicEmail(settings?.email, officialLinks.email);
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-slate-900">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[60] focus:bg-drexel-gold focus:px-4 focus:py-2 focus:text-drexel-navy"
        >
          Skip to content
        </a>
        <PublicChrome><SiteNav
          dragonLink={dragonLink}
          alumni={Boolean(alumniPage?.enabled)}
          socials={(settings?.socialLinks ?? []).flatMap((l) => {
            const href = publicUrl(l.url);
            return href && l.label?.trim() ? [{ label: l.label.trim(), href }] : [];
          })}
        /></PublicChrome>
        <main id="main" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <PublicChrome>
          <SiteFooter dragonLink={dragonLink} email={email} socialLinks={settings?.socialLinks} />
        {/* Ask GSA chatbot: off unless CHAT_ENABLED is "true" (everyone) or "preview" (?ask=preview) in Cloudflare. */}
        {(CHAT_MODE === "true" || CHAT_MODE === "preview") && <AskWidget mode={CHAT_MODE} />}
        <Analytics />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(siteJsonLd(seo, { email, socials: (settings?.socialLinks ?? []).flatMap((l) => (publicUrl(l.url) ? [publicUrl(l.url)!] : [])) })) }} />
        </PublicChrome>
      </body>
    </html>
  );
}

