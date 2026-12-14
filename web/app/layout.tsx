import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/chrome/site-footer";
import { StickyHeader } from "@/components/chrome/sticky-header";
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
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-drexel-navy"
        >
          Skip to content
        </a>
        <StickyHeader>
          <div className="bg-gradient-to-b from-drexel-blue to-drexel-navy">
            <div className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-4 pr-32 sm:px-8 md:pr-8 group-data-[compact=true]:py-1.5 motion-safe:transition-[padding]">
              <Link href="/" className="flex min-h-11 items-center gap-3 sm:gap-4">
                <Image
                  src="/gsa-seal.png"
                  alt=""
                  width={72}
                  height={72}
                  priority
                  unoptimized
                  className="h-14 w-14 shrink-0 group-data-[compact=true]:h-10 group-data-[compact=true]:w-10 sm:h-[4.5rem] sm:w-[4.5rem] sm:group-data-[compact=true]:h-11 sm:group-data-[compact=true]:w-11 motion-safe:transition-[width,height]"
                />
                <span>
                  <span className="block font-display text-2xl leading-none font-bold tracking-wide uppercase group-data-[compact=true]:text-lg sm:text-4xl sm:group-data-[compact=true]:text-2xl">
                    Graduate Student Association
                  </span>
                  <span className="mt-1 block font-display text-sm font-semibold tracking-[0.2em] text-drexel-gold uppercase group-data-[compact=true]:text-xs sm:text-base">
                    Drexel University
                  </span>
                </span>
              </Link>
              <ul className="ml-auto hidden gap-5 text-sm md:flex">
                <li><a className="inline-flex min-h-11 items-center hover:text-drexel-gold hover:underline" href={dragonLink}>DragonLink</a></li>
                <li><Link className="inline-flex min-h-11 items-center hover:text-drexel-gold hover:underline" href="/contact/">Contact</Link></li>
              </ul>
            </div>
          </div>
          <SiteNav />
        </StickyHeader>
        <main id="main" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <SiteFooter dragonLink={dragonLink} email={email} socialLinks={settings?.socialLinks} />
      </body>
    </html>
  );
}
