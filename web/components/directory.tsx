import type { DirectoryEntry } from "@/lib/content";
import { publicUrl } from "@/lib/sanity";
import { DirectoryBrowser } from "./sections/directory-browser";

export function Directory({ entries, noun = "entries", allowAlphabetical }: {
  entries: DirectoryEntry[];
  noun?: string;
  allowAlphabetical?: boolean;
}) {
  const data = entries.map(({ _id, title, category, description, audience, url }) => ({
    id: _id,
    title,
    category: category || "Other",
    description: description ?? "",
    audience: audience ?? null,
    href: publicUrl(url),
  }));
  return <DirectoryBrowser entries={data} noun={noun} allowAlphabetical={allowAlphabetical} />;
}
