import type { Metadata } from "next";
import { getSiteContent } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { LegalPage } from "@/components/sections/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  return buildMetadata(seo, { path: "/privacy/", title: "Privacy", description: "What the Drexel GSA website and board portal collect, and how it is used." });
}

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" intro="What this website and the GSA board portal collect, and what we do with it." updated="December 23, 2026">
      <h2>The public website</h2>
      <p>You can read the site without an account. We don&apos;t use advertising or tracking cookies. Cloudflare, which hosts the site, keeps standard server logs for security.</p>
      <ul>
        <li><strong>Ask GSA chatbot:</strong> your question is sent to Cloudflare Workers AI to write an answer. We don&apos;t keep questions with your name. Please don&apos;t type personal details into it.</li>
        <li><strong>Request form:</strong> if you send a co-sponsorship request or feedback, we keep your name, email and message so the board can reply. An admin removes contact details once a request is closed.</li>
        <li><strong>Visit counts:</strong> we count page views and clicks on links (like registration links) to see what is useful. This uses no cookies and stores no addresses: only the page, the site that sent you (for example Instagram), your device type and country. Unique visitors are counted with a scrambled code that changes every day, so we can&apos;t follow anyone over time. If your browser sends Do Not Track or Global Privacy Control, nothing is counted.</li>
        <li><strong>Rate limits:</strong> to stop abuse we store a scrambled (hashed) form of your network address for a short time, never the address itself.</li>
      </ul>

      <h2>The board portal and &ldquo;Sign in with Notion&rdquo;</h2>
      <p>The portal at <code>/portal/</code> is only for current GSA board members. When you sign in with Notion, Notion tells us your name, email address and which Notion workspace you used. We use that only to check that you are in the GSA workspace and on the board roster.</p>
      <ul>
        <li>We don&apos;t read, copy or store any of your Notion pages. If Notion asks which pages to share, you can leave them all unchecked.</li>
        <li>We don&apos;t keep the access key Notion gives us. Your sign-in is a cookie on your own browser that expires after 12 hours.</li>
        <li>The portal stores board work records: the roster, training progress, requests, deadlines, reports and an audit log of changes. It is never shown publicly.</li>
        <li>You can remove the GSA connection at any time in Notion under Settings → Connections.</li>
      </ul>

      <h2>Who can see it, and how long we keep it</h2>
      <p>Only signed-in board members see portal data, and only admins can change the roster. When someone leaves the board, their access ends right away. We keep board records for handover between terms and delete personal details that are no longer needed.</p>

      <h2>Questions or removal requests</h2>
      <p>Ask us to see, fix or delete your information through the <Link href="/contact/">Contact page</Link>.</p>
    </LegalPage>
  );
}

