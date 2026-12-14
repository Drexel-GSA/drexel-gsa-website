import Image from "next/image";
import { publicUrl, type PublicImage } from "@/lib/sanity";

export function CmsImage({
  image,
  maxWidth,
  className,
  square,
}: {
  image?: PublicImage | null;
  maxWidth: number;
  className?: string;
  /** Square, cropped thumbnail that links to the full photo. */
  square?: boolean;
}) {
  if (!image?.alt?.trim() || !image.width || !image.height) return null;
  const href = publicUrl(image.url);
  if (!href) return null;

  const assetUrl = new URL(href);
  if (assetUrl.hostname !== "cdn.sanity.io") return null;
  if (square) {
    const full = new URL(href);
    full.searchParams.set("w", "1600");
    full.searchParams.set("auto", "format");
    assetUrl.searchParams.set("w", String(maxWidth));
    assetUrl.searchParams.set("h", String(maxWidth));
    assetUrl.searchParams.set("fit", "crop");
    assetUrl.searchParams.set("auto", "format");
    return (
      <a href={full.href} className={`block bg-slate-200 ${className ?? ""}`}>
        <Image
          src={assetUrl.href}
          alt={image.alt}
          width={maxWidth}
          height={maxWidth}
          className="aspect-square h-auto w-full object-cover hover:opacity-90"
          unoptimized
        />
      </a>
    );
  }
  const width = Math.min(image.width, maxWidth);
  const height = Math.max(1, Math.round((width / image.width) * image.height));
  assetUrl.searchParams.set("w", String(width));
  assetUrl.searchParams.set("auto", "format");

  return (
    <figure className={className}>
      <Image
        src={assetUrl.href}
        alt={image.alt}
        width={width}
        height={height}
        className="h-auto max-w-full"
        unoptimized
      />
      {image.credit?.trim() && <figcaption className="mt-1 text-xs text-slate-500">Photo: {image.credit}</figcaption>}
    </figure>
  );
}
