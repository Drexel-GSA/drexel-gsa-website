import Image from "next/image";
import { publicUrl, type PublicImage } from "@/lib/sanity";

/** Thumbnail (square crop) and full-size URLs for a gallery photo, or null if unusable. */
export function cmsGalleryUrls(image: PublicImage | null | undefined, thumb: number) {
  if (!image?.alt?.trim() || !image.width || !image.height) return null;
  const href = publicUrl(image.url);
  if (!href) return null;
  const src = new URL(href);
  if (src.hostname !== "cdn.sanity.io") return null;
  const full = new URL(href);
  full.searchParams.set("w", "1600");
  full.searchParams.set("auto", "format");
  src.searchParams.set("w", String(thumb));
  src.searchParams.set("h", String(thumb));
  src.searchParams.set("fit", "crop");
  src.searchParams.set("auto", "format");
  const w = Math.min(image.width, 1600);
  const h = Math.max(1, Math.round((w / image.width) * image.height));
  return { src: src.href, full: full.href, alt: image.alt, w, h };
}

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
    const urls = cmsGalleryUrls(image, maxWidth)!;
    return (
      <a href={urls.full} className={`block bg-slate-200 ${className ?? ""}`}>
        <Image
          src={urls.src}
          alt={image.alt}
          width={maxWidth}
          height={maxWidth}
          className="aspect-square h-auto w-full object-cover hover:opacity-90"
          loading="lazy"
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
