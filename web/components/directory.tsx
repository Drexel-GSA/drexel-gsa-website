import type { DirectoryEntry } from "@/lib/content";
import { publicUrl } from "@/lib/sanity";

export function Directory({ entries }: { entries: DirectoryEntry[] }) {
  const groups = Map.groupBy(entries, ({ category }) => category || "Other");

  return Array.from(groups, ([category, items]) => (
    <section key={category} className="mt-8">
      <h2 className="text-3xl">{category}</h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {items.map(({ _id, title, description, audience, url }) => {
          const href = publicUrl(url);
          return (
            <li key={_id} className="border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm">
              <h3 className="text-xl">
                {href ? <a href={href} className="underline">{title}</a> : title}
              </h3>
              <p className="mt-2">{description}</p>
              {audience && <p className="mt-2 text-sm">{audience}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
