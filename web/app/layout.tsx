import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/chrome/site-footer";
import { getSiteContent } from "@/lib/content";
import { publicEmail, publicUrl } from "@/lib/sanity";
import { officialLinks } from "@/lib/site";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "./globals.css";
import { SiteNav } from "./site-nav";

export const metadata: Metadata = {
  title: {
    default: "Drexel Graduate Student Association",
    template: "%s | Drexel GSA",
  },
  description: "Events, resources, and ways to get involved with Drexel’s Graduate Student Association.",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
  manifest: "/site.webmanifest",
};


export const dynamic = "force-static";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { settings } = await getSiteContent();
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
        <SiteNav dragonLink={dragonLink} />
        <main id="main" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <SiteFooter dragonLink={dragonLink} email={email} socialLinks={settings?.socialLinks} />
      </body>
    </html>
  );
}
