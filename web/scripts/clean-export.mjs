import { rm } from "node:fs/promises";

// Next requires a static param even when Sanity has no published events.
const reservedEvent = new URL("../out/events/_empty/", import.meta.url);
await rm(reservedEvent, { recursive: true, force: true });

// Launch switch: with SITE_INDEXABLE=true, drop the "noindex" header so search engines may list the site.
// Otherwise every page keeps X-Robots-Tag: noindex (see public/_headers).
import { readFile, writeFile } from "node:fs/promises";
if (process.env.SITE_INDEXABLE?.trim() === "true") {
  const headers = new URL("../out/_headers", import.meta.url);
  const text = await readFile(headers, "utf8").catch(() => null);
  if (text !== null) {
    const kept = text.split("\n").filter((line) => !/X-Robots-Tag/i.test(line));
    // Remove a path rule left with no headers under it.
    const cleaned = kept.join("\n").replace(/^\/\*\s*$(?!\n\s+\S)/m, "").trim();
    await writeFile(headers, cleaned ? `${cleaned}\n` : "");
  }
}
