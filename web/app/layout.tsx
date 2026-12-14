import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EditorialLinks } from "@/components/editorial";
import { getSiteContent } from "@/lib/content";
import { publicUrl } from "@/lib/sanity";
import { officialLinks } from "@/lib/site";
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
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-drexel-navy">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:rounded focus:bg-white focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <header className="relative border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-x-6 px-5 py-3 sm:px-8">
            <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 font-bold">
              <span aria-hidden="true" className="h-6 w-1 rounded-full bg-drexel-gold" />
              Drexel GSA
            </Link>
            <SiteNav />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-5 py-4 sm:px-8">
            <p className="font-semibold">Drexel Graduate Student Association</p>
            <ul className="flex flex-wrap gap-x-5 text-sm">
              <li><Link className="inline-flex min-h-11 items-center underline" href="/contact/">Contact</Link></li>
              <li><a className="inline-flex min-h-11 items-center underline" href={dragonLink}>DragonLink</a></li>
            </ul>
            {settings?.socialLinks?.length ? (
              <div className="w-full">
                <EditorialLinks links={settings.socialLinks} />
              </div>
            ) : null}
          </div>
        </footer>
      </body>
    </html>
  );
}
