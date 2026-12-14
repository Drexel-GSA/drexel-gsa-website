import Image from "next/image";
import { publicUrl, type PublicImage } from "@/lib/sanity";

export function CmsImage({
  image,
  maxWidth,
  className,
}: {
  image?: PublicImage | null;
  maxWidth: number;
  className?: string;
}) {
  if (!image?.alt?.trim() || !image.width || !image.height) return null;
  const href = publicUrl(image.url);
  if (!href) return null;

  const assetUrl = new URL(href);
  if (assetUrl.hostname !== "cdn.sanity.io") return null;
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
