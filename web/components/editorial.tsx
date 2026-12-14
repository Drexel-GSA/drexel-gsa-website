import { PortableText, type PortableTextBlock, type PortableTextComponents } from "@portabletext/react";
import type { EditorialLink } from "@/lib/content";
import { publicUrl } from "@/lib/sanity";

const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => <p>{children}</p>,
    h2: ({ children }) => <h2 className="pt-2 text-3xl text-drexel-navy">{children}</h2>,
    h3: ({ children }) => <h3 className="text-2xl text-drexel-navy">{children}</h3>,
  },
  list: {
    bullet: ({ children }) => <ul className="list-disc space-y-1 pl-6">{children}</ul>,
    number: ({ children }) => <ol className="list-decimal space-y-1 pl-6">{children}</ol>,
  },
  marks: {
    link: ({ value, children }) => {
      const href = publicUrl(value?.href);
      return href ? <a href={href} className="font-semibold underline">{children}</a> : <>{children}</>;
    },
  },
};

export function EditorialBody({ body }: { body?: PortableTextBlock[] | null }) {
  if (!body?.length) return null;
  return (
    <div className="mt-5 max-w-3xl space-y-4 text-lg leading-relaxed text-slate-800">
      <PortableText value={body} components={components} />
    </div>
  );
}

export function EditorialLinks({ links }: { links?: EditorialLink[] | null }) {
  const valid = (links ?? []).flatMap(({ _key, label, url }) => {
    const href = publicUrl(url);
    return href && label?.trim() ? [{ key: _key ?? href, label, href }] : [];
  });

  if (valid.length === 0) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-3">
      {valid.map(({ key, label, href }) => (
        <li key={key}>
          <a href={href} className="inline-flex min-h-11 items-center gap-2 border border-drexel-navy bg-white px-4 font-semibold text-drexel-navy hover:bg-drexel-navy hover:text-white">
            {label}
            <span aria-hidden="true">→</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Splits a body at an h2 mentioning "goal": returns body before it and the list items that follow it as plain text. */
export function splitGoals(body?: PortableTextBlock[] | null) {
  const blocks = body ?? [];
  const index = blocks.findIndex((b) => b.style === "h2" && /goal/i.test(blockText(b)));
  if (index < 0) return { body: blocks, heading: null, goals: [] as string[], after: [] as PortableTextBlock[] };
  const rest = blocks.slice(index + 1);
  let end = rest.findIndex((b) => !b.listItem);
  if (end < 0) end = rest.length;
  return {
    body: blocks.slice(0, index),
    heading: blockText(blocks[index]),
    goals: rest.slice(0, end).map(blockText).filter(Boolean),
    after: rest.slice(end),
  };
}

function blockText(block: PortableTextBlock) {
  return (block.children ?? []).map((c) => ("text" in c && typeof c.text === "string" ? c.text : "")).join("").trim();
}
