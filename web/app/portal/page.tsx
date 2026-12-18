import type { Metadata } from "next";
import "@fontsource-variable/hanken-grotesk";
import "@/components/portal/portal.css";
import { PortalApp } from "@/components/portal/portal-app";

/**
 * GSA board portal. The page itself holds no data: everything loads from /api/portal/*,
 * which requires a verified Cloudflare Access sign-in and an active roster entry.
 */
export const metadata: Metadata = {
  title: "Board portal",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function PortalPage() {
  return <PortalApp />;
}

