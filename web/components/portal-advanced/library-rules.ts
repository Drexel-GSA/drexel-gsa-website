/**
 * Documents: the constitution, bylaws, policies and guides. They live in the Notion Docs database: the file in its
 * File column, the text in the page itself, one heading per section. The portal keeps a copy of the text so anyone on
 * the board can read, search and point to one section (for example §3.3.1). Shared by the browser and the server.
 */

export const DOC_CATEGORIES = [
  { key: "governing", label: "Constitution and bylaws" },
  { key: "policy", label: "Policies and procedures" },
  { key: "guide", label: "Guides and manuals" },
  { key: "template", label: "Templates and forms" },
  { key: "records", label: "Meeting records" },
  { key: "other", label: "Other" },
] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number]["key"];
export const isDocCategory = (v: unknown): v is DocCategory => DOC_CATEGORIES.some((c) => c.key === v);
export const categoryLabel = (key: string) => DOC_CATEGORIES.find((c) => c.key === key)?.label ?? "Other";
/** The category for a Notion "Type" option, matched by name; anything else is Other. */
export const categoryFromLabel = (name: string | null | undefined): DocCategory =>
  DOC_CATEGORIES.find((c) => c.label.toLowerCase() === (name ?? "").trim().toLowerCase())?.key ?? "other";

/** `file` is Notion's upload limit on the free plan. */
export const LIBRARY_LIMITS = { file: 5 * 1024 * 1024, text: 400_000, sections: 600, title: 160, body: 20_000 };

/** One section: `ref` is its number ("3.3.1", or "" when unnumbered); `anchor` is what links use (the number, or a name). */
export type DocSection = { ref: string; title: string; depth: number; body: string };
export type DocSectionOut = DocSection & { anchor: string };

/** Gives each section an address for links: its number, or a short name for unnumbered ones, never repeated. */
export function withAnchors(sections: DocSection[]): DocSectionOut[] {
  const used = new Set<string>();
  return sections.map((s) => {
    const base = s.ref || slugify(s.title);
    let anchor = base;
    for (let n = 2; used.has(anchor); n++) anchor = `${base}-${n}`;
    used.add(anchor);
    return { ...s, anchor };
  });
}

/** Reads a heading's text: "3.3.1 Vice President of Finance" → number and title; other headings have no number. */
export function readHeading(text: string, level: number): Pick<DocSection, "ref" | "title" | "depth"> {
  const m = HEADING.exec(text.trim());
  if (m) return { ref: m[1], title: m[2].trim().replace(/[:.]\s*$/, ""), depth: m[1].split(".").length };
  return { ref: "", title: text.trim() || "Untitled section", depth: Math.min(3, Math.max(1, level)) };
}

/** "3.3.1 Vice President of Finance", "1. GSA STRUCTURE". Up to five levels. */
const HEADING = /^(\d{1,2}(?:\.\d{1,2}){0,4})\.?[ \t]+(\S.*)$/;
/** Contents lines: dot or dash leaders, a tab before the page number, or Word's broken-bookmark note. */
const CONTENTS = /([-–—._·]{4,}\s*(\d{1,4}|Error!.*)?\s*$)|(\t\s*\d{1,4}\s*$)|Bookmark not defined/i;
const PAGE_NUMBER = /^\s*(page\s+)?\d{1,3}(\s+of\s+\d{1,3})?\s*$/i;
const BULLET_ONLY = /^[•●▪■◦○·*-]$/;
const BULLET = /^[•●▪■*]\s+(.*)$/;
const SUB_BULLET = /^(?:[◦○]|o)\s+(\S.*)$/;
const LIST_ITEM = /^(\d{1,2}|[a-z]|[ivx]{1,4})[.)]\s+\S/;

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
const parts = (ref: string) => ref.split(".").map(Number);

/** Could `next` follow `prev` in a numbered outline? A child starts at 1; a sibling or a parent's sibling may skip up to two numbers. */
export function follows(prev: string | null, next: string): boolean {
  const n = parts(next);
  if (prev === null) return n[0] === 1 && n.slice(1).every((x) => x === 1);
  const p = parts(prev);
  if (n.length === p.length + 1 && n.slice(0, -1).join(".") === prev) return n[n.length - 1] === 1;
  if (n.length > p.length) return false;
  const k = n.length - 1;
  if (n.slice(0, k).join(".") !== p.slice(0, k).join(".")) return false;
  const step = n[k] - p[k];
  return step >= 1 && step <= 3;
}

function normalize(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\f\v]/g, "\n")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .replace(/[\u0000-\u0008\u000e-\u001f\u007f]/g, "");
}

/** Turns the lines under one heading into paragraphs: wrapped lines joined, bullets and numbered items kept on their own. */
function tidy(lines: string[], sparse: boolean): string {
  const out: string[] = [];
  let cur = "";
  let bullet = false;
  const flush = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = "";
  };
  for (const raw of lines) {
    const t = raw.trim().replace(/\s{2,}/g, " ");
    if (!t) {
      if (!bullet) flush();
      continue;
    }
    if (BULLET_ONLY.test(t)) {
      flush();
      bullet = true;
      continue;
    }
    const b = BULLET.exec(t);
    const sub = SUB_BULLET.exec(t);
    if (bullet) {
      flush();
      cur = `• ${t}`;
      bullet = false;
    } else if (b) {
      flush();
      cur = `• ${b[1]}`;
    } else if (sub && /^[A-Z(“"]/.test(sub[1])) {
      flush();
      cur = `◦ ${sub[1]}`;
    } else if (LIST_ITEM.test(t)) {
      flush();
      cur = t;
    } else if (sparse && cur && /[.:;]$/.test(cur) && /^[A-Z“"(]/.test(t)) {
      // Pasted text often has no blank lines: start a new paragraph after a sentence that ends a line.
      flush();
      cur = t;
    } else {
      cur = cur ? (cur.endsWith("-") && /^[a-z]/.test(t) ? cur.slice(0, -1) + t : `${cur} ${t}`) : t;
    }
  }
  flush();
  return out.join("\n\n");
}

/**
 * Splits a document's text into numbered sections. Works on text copied from a PDF or Word file.
 * The contents list, if there is one, is used to tell real top-level headings from numbered lists in the text.
 * Text without numbered headings comes back as one section, so it can still be read and searched.
 */
export function parseSections(text: string): DocSection[] {
  const lines = normalize(text).split("\n");
  const contents = new Map<string, string>();
  for (const l of lines) {
    const t = l.trim();
    const m = CONTENTS.test(t) && HEADING.exec(t.replace(CONTENTS, "").trim());
    if (m) contents.set(m[1], m[2]);
  }
  const useContents = contents.size >= 3;
  const blankShare = lines.filter((l) => !l.trim()).length / Math.max(1, lines.length);
  const sparse = blankShare < 0.08;

  const found: { ref: string; title: string; lines: string[] }[] = [];
  let prev: string | null = null;
  for (const l of lines) {
    const t = l.trim();
    if (CONTENTS.test(t) || PAGE_NUMBER.test(t)) continue;
    const m = HEADING.exec(t);
    if (m) {
      const ref = m[1];
      const title = m[2].trim().replace(/\s{2,}/g, " ").replace(/[:.]\s*$/, "");
      const depth = ref.split(".").length;
      let ok = /^[A-Za-z(“"']/.test(title) && title.length <= 120 && follows(prev, ref);
      if (ok && depth === 1) {
        // A top-level heading: check it against the contents list, or else expect a short title, not a sentence.
        const listed = contents.get(ref);
        ok = useContents ? Boolean(listed) && words(listed!)[0] === words(title)[0] : words(title).length <= 10 && !/[.;,]$/.test(m[2].trim());
      }
      if (ok) {
        found.push({ ref, title, lines: [] });
        prev = ref;
        continue;
      }
    }
    if (found.length) found[found.length - 1].lines.push(l);
  }

  if (!found.length) {
    const body = tidy(lines.filter((l) => !PAGE_NUMBER.test(l.trim()) && !CONTENTS.test(l.trim())), sparse);
    return body ? [{ ref: "", title: "Full text", depth: 1, body: body.slice(0, LIBRARY_LIMITS.body) }] : [];
  }
  return found.slice(0, LIBRARY_LIMITS.sections).map((s) => ({
    ref: s.ref,
    title: s.title.slice(0, 160),
    depth: s.ref.split(".").length,
    body: tidy(s.lines, sparse).slice(0, LIBRARY_LIMITS.body),
  }));
}

/** A short, stable name for a document's address: "GSA Bylaws & Constitution" → "gsa-bylaws-constitution". */
export function slugify(title: string): string {
  const s = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return s || "document";
}

/** The portal address of a document, or of one section in it. */
export const docHash = (slug: string, anchor?: string) => `#library/${slug}${anchor ? `/${anchor}` : ""}`;

/** Reads "#library/<slug>/<anchor>" back. */
export function readHash(hash: string): { slug: string | null; anchor: string | null } {
  const [first, slug, anchor] = hash.replace(/^#/, "").split("/");
  if (first !== "library") return { slug: null, anchor: null };
  const okSlug = slug && /^[a-z0-9-]{1,60}$/.test(slug) ? slug : null;
  const okAnchor = anchor && /^[a-z0-9.-]{1,64}$/.test(anchor) ? anchor : null;
  return { slug: okSlug, anchor: okSlug ? okAnchor : null };
}

/** How to cite a section in an email, an agenda or a vote: "GSA Bylaws & Constitution (2026–2027), §3.3.1 Vice President of Finance". */
export function citation(doc: { title: string; edition?: string | null }, s: { ref: string; title: string }): string {
  const name = doc.edition ? `${doc.title} (${doc.edition})` : doc.title;
  return s.ref ? `${name}, §${s.ref} ${s.title}` : `${name}, ${s.title}`;
}

/** Section numbers mentioned in text such as "see §3.1 and § 7.2": for linking them later (votes, notes). */
export const mentionedRefs = (text: string) => [...new Set([...text.matchAll(/§\s?(\d{1,2}(?:\.\d{1,2}){0,4})/g)].map((m) => m[1]))];

export type SectionHit = { index: number; ref: string; title: string; snippet: string };

/** Sections that mention every word of the query, titles first, each with a short piece of the matching text. */
export function searchSections(sections: DocSection[], query: string, limit = 30): SectionHit[] {
  const terms = words(query);
  if (!terms.length) return [];
  const hits: (SectionHit & { score: number })[] = [];
  sections.forEach((s, index) => {
    const head = `${s.ref} ${s.title}`.toLowerCase();
    const body = s.body.toLowerCase();
    if (!terms.every((w) => head.includes(w) || body.includes(w))) return;
    const inTitle = terms.filter((w) => head.includes(w)).length;
    const at = body.indexOf(terms.find((w) => body.includes(w)) ?? "\u0000");
    const from = Math.max(0, at - 60);
    const snippet = at < 0 ? s.body.slice(0, 140) : `${from ? "…" : ""}${s.body.slice(from, at + 100).replace(/\s+/g, " ").trim()}…`;
    hits.push({ index, ref: s.ref, title: s.title, snippet, score: inTitle * 10 - s.depth });
  });
  return hits
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((h): SectionHit => ({ index: h.index, ref: h.ref, title: h.title, snippet: h.snippet }));
}

/** A link into someone's own OneDrive ("drexel0-my.sharepoint.com"): it stops working when that person leaves Drexel. */
export const personalLink = (url: string | null | undefined) => Boolean(url && /^https:\/\/[a-z0-9-]+-my\.sharepoint\.com\//i.test(url));

export const fileSize = (n: number | null | undefined) => (!n ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
