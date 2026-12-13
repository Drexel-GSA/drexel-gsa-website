import { createClient } from "@sanity/client";

export function getPublicSanityClient() {
  const projectId = process.env.SANITY_PROJECT_ID?.trim();

  if (!projectId) return null;

  return createClient({
    projectId,
    dataset: process.env.SANITY_DATASET?.trim() || "production",
    apiVersion: "2026-01-01",
    perspective: "published",
    useCdn: false,
  });
}

export const imageProjection = `{
  alt, credit, "url": asset->url,
  "width": asset->metadata.dimensions.width,
  "height": asset->metadata.dimensions.height
}`;

export type PublicImage = {
  url: string | null;
  alt: string | null;
  credit?: string | null;
  width: number | null;
  height: number | null;
};

export function publicUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function publicEmail(value: string | null | undefined, fallback: string) {
  return value && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(value) ? value : fallback;
}
