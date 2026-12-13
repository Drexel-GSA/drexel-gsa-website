import { PortableText, type PortableTextBlock, type PortableTextComponents } from "@portabletext/react";
import type { EditorialLink } from "@/lib/content";
import { publicUrl } from "@/lib/sanity";

const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => <p>{children}</p>,
    h2: ({ children }) => <h2 className="text-2xl font-bold">{children}</h2>,
    h3: ({ children }) => <h3 className="text-xl font-bold">{children}</h3>,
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
    <div className="mt-5 max-w-2xl space-y-4 leading-relaxed">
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
    <ul className="mt-3 flex flex-wrap gap-x-5">
      {valid.map(({ key, label, href }) => (
        <li key={key}>
          <a href={href} className="inline-flex min-h-11 items-center font-semibold underline">
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}
