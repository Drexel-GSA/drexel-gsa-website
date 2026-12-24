import type { Metadata } from "next";
import { getSiteContent } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { LegalPage } from "@/components/sections/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  return buildMetadata(seo, { path: "/terms/", title: "Terms of use", description: "Terms for using the Drexel GSA website and board portal." });
}

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" intro="The simple rules for using this website and the GSA board portal." updated="December 17, 2026">
      <h2>The website</h2>
      <p>This site is run by the Drexel University Graduate Student Association (GSA) to share events, resources and news with graduate students. Event details can change, so check the event page or DragonLink before you go.</p>
      <p>The Ask GSA chatbot answers from this website&apos;s pages and can be wrong. It is not medical, legal, immigration or financial advice. For emergencies call 911 or Drexel Public Safety at 215.895.2222.</p>

      <h2>The board portal</h2>
      <ul>
        <li>The portal is only for current GSA board members on the roster. Don&apos;t share your sign-in.</li>
        <li>Use it only for GSA work. Keep what you see there inside the board.</li>
        <li>Don&apos;t upload other students&apos; private information, such as student ID numbers, health information, receipts or travel award applications.</li>
        <li>Admins can remove access at any time, for example when a term ends.</li>
      </ul>

      <h2>Drexel policies still apply</h2>
      <p>Using this site and portal is also covered by Drexel University&apos;s policies, including its acceptable use and student conduct policies.</p>

      <h2>Changes and contact</h2>
      <p>We may update these terms. The date at the top shows the latest version. Questions? Use the <Link href="/contact/">Contact page</Link>.</p>
    </LegalPage>
  );
}

