import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CmsImage } from "@/components/cms-image";
import { EditorialBody } from "@/components/editorial";
import { eventStatusLabel, formatEasternDate, getPublishedEvents } from "@/lib/events";
import { publicUrl } from "@/lib/sanity";

type EventPageProps = { params: Promise<{ slug: string }> };

export const dynamic = "force-static";
export const dynamicParams = false;

export async function generateStaticParams() {
  const { items } = await getPublishedEvents();

  // Static export requires one parameter. The build removes this reserved path.
  return items.length === 0 ? [{ slug: "_empty" }] : items.map(({ slug }) => ({ slug }));
}

async function findEvent(params: EventPageProps["params"]) {
  const { slug } = await params;
  const { items } = await getPublishedEvents();
  const event = items.find((item) => item.slug === slug);
  if (!event) notFound();
  return event;
}

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const event = await findEvent(params);
  return { title: event.title, description: event.summary };
}

export default async function EventPage({ params }: EventPageProps) {
  const event = await findEvent(params);
  const href = publicUrl(event.registrationUrl);
  const details = [
    { label: "Starts", value: formatEasternDate(event.startsAt), timestamp: event.startsAt },
    { label: "Ends", value: formatEasternDate(event.endsAt), timestamp: event.endsAt },
    { label: "Event format", value: event.modality },
    { label: "Venue", value: event.venue },
    { label: "Online access", value: event.onlineDetails },
    { label: "Organizer", value: event.department },
    { label: "Category", value: event.category },
    { label: "Eligibility", value: event.eligibility },
    { label: "Cost", value: event.cost },
    { label: "Accessibility", value: event.accessibility },
    { label: "Registration opens", value: formatEasternDate(event.registrationOpensAt), timestamp: event.registrationOpensAt },
    { label: "Registration closes", value: formatEasternDate(event.registrationClosesAt), timestamp: event.registrationClosesAt },
  ].filter(({ value }) => Boolean(value));
  const status = event.status && eventStatusLabel[event.status];

  return (
    <article className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <Link href="/events/" className="inline-flex min-h-11 items-center font-semibold underline">
        Back to events
      </Link>
      <h1 className="mt-3 text-4xl font-bold tracking-tight">{event.title}</h1>
      {status && <p className="mt-3 font-semibold">{status}</p>}
      <p className="mt-4 max-w-2xl leading-relaxed">{event.summary}</p>
      {details.length > 0 && (
        <dl className="mt-6 grid max-w-3xl gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
          {details.map(({ label, value, timestamp }) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd className="mt-1">{timestamp ? <time dateTime={timestamp}>{value}</time> : value}</dd>
            </div>
          ))}
        </dl>
      )}
      {href && (
        <a href={href} className="mt-5 inline-flex min-h-11 items-center font-semibold underline">
          View official event listing
        </a>
      )}
      <EditorialBody body={event.body} />
      <CmsImage image={event.image} maxWidth={960} className="mt-6 max-w-2xl" />
    </article>
  );
}
