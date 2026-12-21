// Builds out/ask-index.json: the text of every finished page, split into small sections,
// for the "Ask GSA" chatbot (functions/api/ask.ts). Runs after `next build`.
// It reads the real HTML the site serves, so the bot only knows what visitors can see.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../out/", import.meta.url));
const MAX = 1400; // characters per section
// Never index authenticated routes, even if their static shell contains no private data.
const SKIP = [/^404/, /^_not-found/, /^_next/, /^events\/_empty/, /^portal(?:\/|$)/];

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name === "index.html") yield path;
  }
}

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", middot: "·", hellip: "…" };
const decode = (s) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (entities[e.toLowerCase()] ?? m),
  );

const toText = (html) =>
  decode(
    html
      .replace(/<(script|style|svg|noscript|template|nav)\b[\s\S]*?<\/\1>/gi, " ")
      // Keep where outside links go (DragonLink pages, forms, email) so answers can point to them.
      .replace(/<a\b[^>]*href="((?:https?:|mailto:)[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (m, href, inner) => `${inner} [${decode(href).replace(/^mailto:/, "")}]`)
      .replace(/<[^>]*\baria-hidden="true"[^>]*>[\s\S]*?<\/(span|div)>/gi, " ")
      .replace(/<(br|\/p|\/li|\/h[1-6]|\/dt|\/dd|\/tr|\/div|\/section|\/article)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();

function sections(mainHtml) {
  // Split before every h2/h3 so each section keeps its heading.
  // Drop the "previous/next" and "more events" blocks: they describe other events.
  const cleaned = mainHtml.replace(/<section\b[^>]*aria-labelledby="more-title"[\s\S]*?<\/section>/gi, " ");
  const parts = cleaned.split(/(?=<h[23]\b)/i);
  const result = [];
  for (const part of parts) {
    const heading = toText((part.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i) ?? [])[1] ?? "");
    const text = toText(part);
    if (text.length < 30 || /^(More events|Keep exploring)$/i.test(heading)) continue;
    for (let i = 0; i < text.length; i += MAX) result.push({ heading, text: text.slice(i, i + MAX) });
  }
  // Merge very small neighbours so answers have enough context.
  const merged = [];
  for (const s of result) {
    const last = merged.at(-1);
    if (last && last.text.length + s.text.length < MAX / 2) last.text += `\n${s.text}`;
    else merged.push({ ...s });
  }
  return merged;
}

const chunks = [];
for await (const file of htmlFiles(out)) {
  const rel = relative(out, file).split(sep).join("/");
  const path = `/${rel.replace(/index\.html$/, "")}`;
  if (SKIP.some((re) => re.test(path.slice(1)))) continue;
  const html = await readFile(file, "utf8");
  if (/http-equiv="refresh"/i.test(html)) continue; // old addresses that forward elsewhere
  if (/<meta name="robots" content="noindex[^"]*"\s*\/?>/i.test(html) && path.includes("not-found")) continue;
  const title = decode((html.match(/<title>([\s\S]*?)<\/title>/i) ?? [])[1] ?? path).replace(/\s*\|\s*Drexel GSA$/, "").trim();
  const main = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) ?? [])[1];
  if (!main) continue;
  for (const s of sections(main)) {
    chunks.push({ url: path, title, heading: s.heading && s.heading !== title ? s.heading : "", text: s.text });
  }
}

const index = { builtAt: new Date().toISOString(), chunks };
await writeFile(join(out, "ask-index.json"), JSON.stringify(index));
console.log(`Ask GSA index: ${chunks.length} sections from ${new Set(chunks.map((c) => c.url)).size} pages`);
