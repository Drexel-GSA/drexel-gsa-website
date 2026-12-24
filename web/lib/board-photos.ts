import { publicUrl } from "@/lib/sanity";
import type { BoardPerson } from "@/lib/board";

/** A face-friendly portrait crop of a Sanity headshot (null if it isn't a usable Sanity image). */
export function headshot(image: { url: string | null; alt?: string | null } | null | undefined, name: string): BoardPerson["photo"] {
  const href = publicUrl(image?.url);
  if (!href || new URL(href).hostname !== "cdn.sanity.io") return null;
  const at = (w: number) => {
    const u = new URL(href);
    u.searchParams.set("w", String(w));
    u.searchParams.set("h", String(Math.round(w * 1.25)));
    u.searchParams.set("fit", "crop");
    u.searchParams.set("crop", "top");
    u.searchParams.set("auto", "format");
    return u.href;
  };
  return { src: at(480), srcSet: `${at(320)} 320w, ${at(480)} 480w, ${at(720)} 720w`, alt: image?.alt?.trim() || `Photo of ${name}` };
}

