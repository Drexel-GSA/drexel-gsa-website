import type { DirectoryEntry } from "@/lib/content";
import { publicUrl } from "@/lib/sanity";

export function Directory({ entries }: { entries: DirectoryEntry[] }) {
  const groups = Map.groupBy(entries, ({ category }) => category || "Other");

  return Array.from(groups, ([category, items]) => (
    <section key={category} className="mt-8">
      <h2 className="text-2xl font-bold">{category}</h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {items.map(({ _id, title, description, audience, url }) => {
          const href = publicUrl(url);
          return (
            <li key={_id} className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-lg font-semibold">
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
