import type { Metadata } from "next";
import Link from "next/link";
import { getSiteContent } from "@/lib/content";
import { eventStatusLabel, formatEasternDate, getPublishedEvents } from "@/lib/events";
import { publicUrl } from "@/lib/sanity";
import { officialLinks } from "@/lib/site";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Events" };

export default async function EventsPage() {
  const [{ source, items }, { settings }] = await Promise.all([getPublishedEvents(), getSiteContent()]);
  const dragonLink = publicUrl(settings?.dragonLinkUrl) ?? officialLinks.dragonLink;

  return (
    <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-bold tracking-tight">Events</h1>
      {source === "sample" && (
        <p className="mt-4">This preview uses a sample event. Find current GSA events on DragonLink.</p>
      )}
      {items.length > 0 ? (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {items.map(({ slug, title, summary, status, startsAt, modality }) => {
            const start = formatEasternDate(startsAt);
            const details = [status && eventStatusLabel[status], start, modality].filter(Boolean);

            return (
              <li key={slug} className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-xl font-semibold">
                  <Link href={`/events/${slug}/`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                    {title}
                  </Link>
                </h2>
                {details.length > 0 && <p className="mb-2 text-sm font-semibold">{details.join(" · ")}</p>}
                <p>{summary}</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4">There are no published events yet.</p>
      )}
      <a href={dragonLink} className="mt-5 inline-flex min-h-11 items-center font-semibold underline">
        View GSA on DragonLink
      </a>
    </section>
  );
}
