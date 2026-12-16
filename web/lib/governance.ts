import type { PortableTextBlock } from "@portabletext/react";
import { getPublicSanityClient } from "@/lib/sanity";

export type GovDoc = {
  _id: string;
  title: string;
  kind: "constitution" | "bylaws" | "policy";
  adoptedOn?: string | null;
  amendedOn?: string | null;
  summary?: string | null;
  pdfUrl?: string | null;
  body?: PortableTextBlock[] | null;
};
export type GovArticle = { id: string; title: string; text: string; sections: { id: string; title: string }[]; blocks: PortableTextBlock[] };

const order = { constitution: 0, bylaws: 1, policy: 2 };

export async function getGoverningDocs(): Promise<GovDoc[]> {
  const client = getPublicSanityClient();
  if (!client) return [];
  const docs = await client.fetch<GovDoc[]>(
    `*[_type == "governingDocument" && !(_id in path("drafts.**"))]{_id, title, kind, adoptedOn, amendedOn, summary, "pdfUrl": pdf.asset->url, body}`,
    {}, { cache: "force-cache" },
  );
  return docs.filter((d) => d.title?.trim()).sort((a, b) => order[a.kind] - order[b.kind] || a.title.localeCompare(b.title));
}

export const blockText = (b: PortableTextBlock) =>
  (b.children ?? []).map((c) => ("text" in c && typeof c.text === "string" ? c.text : "")).join("").trim();

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** Splits a body into articles at each Heading 2. Text before the first heading becomes a "Preamble". */
export function toArticles(doc: GovDoc): GovArticle[] {
  const out: GovArticle[] = [];
  const prefix = slugify(doc.kind === "policy" ? doc.title : doc.kind);
  for (const b of doc.body ?? []) {
    if (b.style === "h2" || !out.length) {
      const title = b.style === "h2" ? blockText(b) : "Preamble";
      out.push({ id: `${prefix}-${slugify(title) || out.length}`, title, text: "", sections: [], blocks: [] });
      if (b.style === "h2") continue;
    }
    const a = out[out.length - 1];
    if (b.style === "h3") {
      const t = blockText(b);
      const id = `${a.id}-${slugify(t) || a.sections.length}`;
      a.sections.push({ id, title: t });
      a.blocks.push({ ...b, _key: id } as PortableTextBlock);
    } else a.blocks.push(b);
    a.text += " " + blockText(b);
  }
  return out;
}
