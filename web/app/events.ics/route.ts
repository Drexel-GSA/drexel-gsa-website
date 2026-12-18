import { BUILT_AT } from "@/lib/build-time";
import { getPublishedEventsForRoute } from "@/lib/events";
import { calendar, type IcsEvent } from "@/lib/ics";
import { SITE_URL } from "@/lib/seo";

/**
 * /events.ics : a calendar people can subscribe to (Outlook, Google, Apple).
 * Written once per build. Every Sanity publish and the daily rebuild refresh it, so no server is needed.
 */
export const dynamic = "force-static";

export async function GET() {
  const { items } = await getPublishedEventsForRoute();
  const events: IcsEvent[] = items.flatMap((e) => {
    const start = e.startsAt ? Date.parse(e.startsAt) : NaN;
    if (!Number.isFinite(start)) return [];
    const end = e.endsAt ? Date.parse(e.endsAt) : NaN;
    const page = `${SITE_URL}/events/${e.slug}/${e.anchor ? `#${e.anchor}` : ""}`;
    const where = e.modality === "Virtual" ? "Online" : e.venue;
    const note = [e.note, e.summary, e.registrationUrl ? `Register: ${e.registrationUrl}` : null, `Details: ${page}`].filter(Boolean).join("\n\n");
    return [
      {
        uid: `${e.slug}${e.dateKey ? `-${e.dateKey}` : ""}@drexel-gsa`,
        start,
        end: Number.isFinite(end) ? end : null,
        title: e.status === "canceled" ? `Canceled: ${e.title}` : e.title,
        location: where,
        description: note,
        url: page,
        status: e.status === "canceled" ? "CANCELLED" : e.dateTentative ? "TENTATIVE" : "CONFIRMED",
        stamp: BUILT_AT,
      } satisfies IcsEvent,
    ];
  });
  return new Response(calendar(events, "Drexel GSA events"), {
    headers: { "content-type": "text/calendar; charset=utf-8" },
  });
}

