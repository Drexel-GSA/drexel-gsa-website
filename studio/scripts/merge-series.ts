/**
 * Merges separate events that repeat (for example the monthly Free Produce Pop-up)
 * into ONE event with a "Dates" list. Each old event becomes one date, keeping its
 * own time, status, registration link and photos. Old web addresses keep working.
 *
 *   cd studio
 *   npx sanity exec scripts/merge-series.ts --with-user-token -- produce            (preview only)
 *   npx sanity exec scripts/merge-series.ts --with-user-token -- produce --apply    (make the change)
 *
 * Series names: "produce" (Free Produce Pop-up), "senate" (GSA Senate Meeting).
 * Before changing anything, --apply saves a backup of the old events to
 * scripts/backup-<series>-<time>.json. Uses the dataset in studio/.env.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { getCliClient } from "sanity/cli";

type Raw = Record<string, unknown> & {
  _id: string;
  _type: string;
  title?: string;
  slug?: { current?: string };
  startsAt?: string;
  endsAt?: string;
  image?: unknown;
  gallery?: unknown[];
  venue?: string;
  registrationUrl?: string;
};

const SERIES: Record<string, { match: RegExp; id: string; title: string; slug: string }> = {
  produce: { match: /produce\s*pop[-\s]?up/i, id: "event-series-free-produce-pop-up", title: "Free Produce Pop-up", slug: "free-produce-pop-up" },
  senate: { match: /senate\s+meeting/i, id: "event-series-gsa-senate-meeting", title: "GSA Senate Meeting", slug: "gsa-senate-meeting" },
};

// Fields that describe the event as a whole (taken from the most recent old event).
const SHARED = ["summary", "body", "category", "department", "modality", "venue", "onlineDetails", "accessibility", "eligibility", "cost", "registrationUrl"];

const args = process.argv.slice(2).filter((a) => a !== "--");
const name = args.find((a) => !a.startsWith("--")) ?? "";
const apply = args.includes("--apply");
const series = SERIES[name];
if (!series) {
  console.error(`Pick a series: ${Object.keys(SERIES).join(", ")}`);
  process.exit(1);
}

const client = getCliClient({ apiVersion: "2026-01-01" });
const key = (s: string) => s.replace(/[^a-zA-Z0-9]/g, "").slice(-12) || Math.random().toString(36).slice(2, 10);

async function main() {
  const all = await client.fetch<Raw[]>(`*[_type == "event" && !(_id in path("drafts.**")) && _id != $id]`, { id: series.id });
  const old = all.filter((e) => series.match.test(e.title ?? "")).sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)));
  const existing = await client.fetch<Raw | null>(`*[_id == $id][0]`, { id: series.id });

  if (!old.length) {
    console.log(`No separate "${series.title}" events left to merge.${existing ? " The merged event already exists." : ""}`);
    return;
  }

  console.log(`Found ${old.length} "${series.title}" events to merge:`);
  for (const e of old) {
    const photos = Array.isArray(e.gallery) ? e.gallery.length : 0;
    console.log(`  ${String(e.startsAt ?? "no date").slice(0, 10)}  ${e.title}  (${e.slug?.current})${photos ? `  ${photos} photos` : ""}`);
  }

  const latest = [...old].reverse();
  const base = latest[0];
  const shared = Object.fromEntries(SHARED.flatMap((f) => (base[f] !== undefined ? [[f, base[f]]] : [])));
  const image = latest.find((e) => e.image)?.image;

  const prevDates = (existing?.dates as Raw[] | undefined) ?? [];
  const dates = [
    ...prevDates,
    ...old.map((e) => ({
      _type: "eventDate",
      _key: key(e._id),
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      status: e.status ?? "scheduled",
      previousStartsAt: e.previousStartsAt,
      dateTentative: e.dateTentative ?? false,
      venue: e.venue && e.venue !== shared.venue ? e.venue : undefined,
      registrationUrl: e.registrationUrl && e.registrationUrl !== shared.registrationUrl ? e.registrationUrl : undefined,
      gallery: Array.isArray(e.gallery) && e.gallery.length ? e.gallery : undefined,
    })),
  ].sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)));

  const formerSlugs = [
    ...new Set([...((existing?.formerSlugs as string[] | undefined) ?? []), ...old.map((e) => e.slug?.current).filter((s): s is string => Boolean(s) && s !== series.slug)]),
  ];

  const merged = {
    ...(existing ?? {}),
    _id: series.id,
    _type: "event",
    title: series.title,
    slug: { _type: "slug", current: series.slug },
    ...shared,
    ...(image ? { image } : {}),
    dates,
    formerSlugs,
  };
  for (const f of ["startsAt", "endsAt", "status", "previousStartsAt", "dateTentative", "gallery"]) delete (merged as Record<string, unknown>)[f];

  console.log(`\nWill create one event "${series.title}" at /events/${series.slug}/ with ${dates.length} dates,`);
  console.log(`then delete the ${old.length} separate events. Their old links will forward to the new page.`);

  if (!apply) {
    console.log("\nPreview only. Nothing changed. Add --apply to do it.");
    return;
  }

  const backup = join(process.cwd(), "scripts", `backup-${name}-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify({ existing, old }, null, 2));
  console.log(`Backup saved: ${backup}`);

  const tx = client.transaction().createOrReplace(merged as Raw);
  for (const e of old) tx.delete(e._id).delete(`drafts.${e._id}`);
  await tx.commit({ visibility: "async" });
  console.log("Done. The website rebuilds on its own in about a minute.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
