import { rm } from "node:fs/promises";

// Next requires a static param even when Sanity has no published events.
const reservedEvent = new URL("../out/events/_empty/", import.meta.url);
await rm(reservedEvent, { recursive: true, force: true });

// Launch switch: with SITE_INDEXABLE=true, drop the site-wide "noindex" (the "/*" rule) so search engines
// may list the site. Other rules keep theirs: the board portal (/portal) is never indexed.
import { readFile, writeFile } from "node:fs/promises";
if (process.env.SITE_INDEXABLE?.trim() === "true") {
  const headers = new URL("../out/_headers", import.meta.url);
  const text = await readFile(headers, "utf8").catch(() => null);
  if (text !== null) {
    const blocks = text.split(/\n(?=\S)/).map((block) => {
      const [path, ...rules] = block.split("\n");
      if (path.trim() !== "/*") return block;
      const kept = rules.filter((line) => !/X-Robots-Tag/i.test(line) && line.trim());
      return kept.length ? [path, ...kept].join("\n") : "";
    });
    await writeFile(headers, `${blocks.filter((b) => b.trim()).join("\n\n").trim()}\n`);
  }
}

