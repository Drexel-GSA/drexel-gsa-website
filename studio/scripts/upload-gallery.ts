/**
 * Uploads the downloaded DragonLink albums into each matching event's "Event photos".
 *
 *   cd studio
 *   npx sanity exec scripts/upload-gallery.ts --with-user-token -- "E:\Education\Drexel\GSA\gsa-gallery"
 *
 * Uses the dataset in studio/.env (set it to production first). Safe to re-run:
 * identical files reuse the same Sanity asset, and each event's photo list is replaced, not appended.
 */
import { createReadStream, existsSync, readdirSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { getCliClient } from "sanity/cli";

// Folder name contains → event _id on the website.
const ALBUMS: [string, string, string][] = [
  ["Summer Study Break Hike", "event-11410042", "Summer Study Break Hike, August 2025"],
  ["Gradvantage 2025", "event-11434010", "Gradvantage 2025"],
  ["Fresh Produce Pop-up", "event-11610860", "GSA Free Produce Pop-up, September 2025"],
  ["GSA x DUPD", "event-11708262", "GSA x DUPD Town Hall, October 2025"],
  ["Art Therapy event with Drexel Counseling Center", "event-11653543", "Art Therapy Open Studio with the Drexel Counseling Center"],
  ["Halloween at Hersheypark", "event-11767812", "GSA Halloween trip to Hersheypark, October 2025"],
  ["Rockyrun", "event-11847426", "GSA volunteers at the Rocky Run, November 2025"],
  ["Graduate Winter Chill", "event-11914621", "Graduate Winter Chill, December 2025"],
  ["Winter Welcome and Grad Community Forum", "event-12120794", "Winter Welcome and Grad Community Forum, January 2026"],
  ["2026 Ski Trip", "event-12150109", "GSA Winter Ski Trip at Blue Mountain, February 2026"],
  ["Drexel Emerging Graduate Scholars Poster Showcase", "event-12398147", "DEGS Research Showcase, April 2026"],
  ["Dragon Impact Grant 2026", "event-12464658", "Dragon Impact Grant Pitch Event, May 2026"],
  ["Cruise Party 2026", "event-12466857", "GSA Annual Spring Party cruise, May 2026"],
  ["Bucks County Paddle Adventure 2026", "event-12694556", "Bucks County Paddle Adventure, September 2026"],
  ["Dragons Carnival 2026", "event-12698372", "Dragons Carnival Graduate Food Festival, September 2026"],
];

const rootArg = process.argv.slice(2).filter((a) => a !== "--").pop();
if (!rootArg || !existsSync(rootArg)) {
  console.error('Give the gallery folder, for example: -- "E:\\Education\\Drexel\\GSA\\gsa-gallery"');
  process.exit(1);
}
const root: string = rootArg;

const client = getCliClient({ apiVersion: "2026-01-01" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Uploads one file, retrying up to 5 times when the connection drops. */
async function uploadWithRetry(path: string, filename: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await client.assets.upload("image", createReadStream(path), { filename });
    } catch (err) {
      if (attempt >= 5) throw err;
      process.stdout.write(`(retry ${attempt})`);
      await sleep(2000 * attempt);
    }
  }
}
const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("_"));

async function run() {
  console.log(`Dataset: ${client.config().dataset}`);
  let total = 0;
  for (const [match, eventId, label] of ALBUMS) {
    // Folder names are "<date> <album>". Skip 2024 albums so "GSA x DUPD" only matches the 2025 one.
    const folder = folders.find((d) => d.name.includes(match) && !d.name.includes("2024"));
    if (!folder) {
      console.warn(`  ! No folder for "${match}", skipped`);
      continue;
    }
    const event = await client.fetch<{ _id: string; title: string; photos: number } | null>(
      "*[_id == $id][0]{_id, title, \"photos\": count(gallery)}",
      { id: eventId },
    );
    if (!event) {
      console.warn(`  ! Event ${eventId} not in this dataset, skipped "${folder.name}"`);
      continue;
    }
    const files = readdirSync(join(root, folder.name))
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .sort();
    console.log(`\n${event.title}  ←  ${folder.name} (${files.length} photos)`);
    if (event.photos === files.length) {
      console.log("  already done, skipped");
      total += files.length;
      continue;
    }

    const items = [];
    for (const [i, file] of files.entries()) {
      const path = join(root, folder.name, file);
      const asset = await uploadWithRetry(path, `${eventId}-${basename(file, extname(file))}${extname(file).toLowerCase()}`);
      items.push({
        _type: "publicImage",
        _key: `${eventId.replace("event-", "")}-${String(i + 1).padStart(3, "0")}`,
        asset: { _type: "reference", _ref: asset._id },
        alt: `Photo ${i + 1} from ${label}`,
        credit: "Graduate Student Association",
      });
      process.stdout.write(".");
    }
    await client.patch(eventId).set({ gallery: items }).commit();
    total += items.length;
    console.log(`  ✓ ${items.length} photos attached`);
  }
  console.log(`\nDone: ${total} photos attached. Replace the generic alt text in Studio before sharing widely.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
