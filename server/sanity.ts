/**
 * Server-only Sanity client for the portal. Uses SANITY_WRITE_TOKEN (an Editor robot token kept as a
 * Cloudflare secret). The token never reaches the browser: every route checks the member's role first.
 * Publishing a document fires the existing Sanity webhook, which rebuilds the public site.
 */
import { HttpError } from "./http.ts";
import type { Env, Member } from "./types.ts";

export const SANITY_API = "v2025-02-19";

export type SanityConfig = { projectId: string; dataset: string; token: string; fetcher: typeof fetch };

// Cloudflare's fetch must be called unbound ("Illegal invocation" when called as c.fetcher(...)), so wrap it.
const unboundFetch: typeof fetch = (input, init) => fetch(input, init);

export function sanityConfig(env: Env, fetcher: typeof fetch = unboundFetch): SanityConfig {
  const projectId = env.SANITY_PROJECT_ID?.trim() ?? "";
  const dataset = env.SANITY_DATASET?.trim() || "production";
  const token = env.SANITY_WRITE_TOKEN?.trim() ?? "";
  if (!/^[a-z0-9]+$/.test(projectId) || !token) {
    throw new HttpError(503, "Website editing isn't switched on yet. An admin needs to add SANITY_WRITE_TOKEN in Cloudflare.");
  }
  return { projectId, dataset, token, fetcher };
}

const base = (c: SanityConfig) => `https://${c.projectId}.api.sanity.io/${SANITY_API}`;

async function call<T>(c: SanityConfig, url: string, init: RequestInit): Promise<T> {
  const res = await c.fetcher(url, { ...init, headers: { authorization: `Bearer ${c.token}`, ...(init.headers ?? {}) } });
  const data = (await res.json().catch(() => null)) as (T & { error?: { description?: string; type?: string } }) | null;
  if (res.status === 409) throw new HttpError(409, "Someone else changed this since you opened it. Reload to see their changes.");
  if (!res.ok || !data) {
    // Sanity's own message can name fields; it never contains the token.
    throw new HttpError(502, `The website service refused the change${data?.error?.description ? `: ${data.error.description}` : ""}.`);
  }
  return data;
}

/** GROQ query with the raw perspective, so drafts are visible to the portal. */
export async function sanityQuery<T>(c: SanityConfig, query: string, params: Record<string, unknown> = {}): Promise<T> {
  const url = new URL(`${base(c)}/data/query/${c.dataset}`);
  url.searchParams.set("query", query);
  url.searchParams.set("perspective", "raw");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(`$${k}`, JSON.stringify(v));
  const data = await call<{ result: T }>(c, url.toString(), { method: "GET" });
  return data.result;
}

export type Mutation = Record<string, unknown>;

/** One transaction: all mutations apply or none do. */
export async function sanityMutate(c: SanityConfig, mutations: Mutation[]) {
  return call<{ transactionId: string; results: { id: string; operation: string }[] }>(
    c,
    `${base(c)}/data/mutate/${c.dataset}?returnIds=true&visibility=sync`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mutations }) },
  );
}

/** Uploads a checked image; returns the asset id to reference. */
export async function sanityUploadImage(c: SanityConfig, bytes: ArrayBuffer, contentType: string, filename: string) {
  const url = `${base(c)}/assets/images/${c.dataset}?filename=${encodeURIComponent(filename)}&meta=none`;
  const data = await call<{ document: { _id: string } }>(c, url, { method: "POST", headers: { "content-type": contentType }, body: bytes });
  return data.document._id;
}

/** Uploads a checked PDF; returns the file asset id. */
export async function sanityUploadFile(c: SanityConfig, bytes: ArrayBuffer, filename: string) {
  const url = `${base(c)}/assets/files/${c.dataset}?filename=${encodeURIComponent(filename)}`;
  const data = await call<{ document: { _id: string } }>(c, url, { method: "POST", headers: { "content-type": "application/pdf" }, body: bytes });
  return data.document._id;
}

export const isPdf = (b: Uint8Array) => String.fromCharCode(...b.slice(0, 5)) === "%PDF-";
export const MAX_PDF_BYTES = 20 * 1024 * 1024;

// ---- Who may do what -------------------------------------------------------------------------------

export const PUBLISHER_DEPARTMENTS = ["Communications"];

/** Admins and Communications publish; everyone else saves drafts and asks for review. */
export const canPublish = (m: Member) => m.role === "admin" || PUBLISHER_DEPARTMENTS.includes(m.department ?? "");

/** Officers edit their own department's events; publishers and admins edit all. */
export const canEditOwned = (m: Member, ownerDepartment: string | null) =>
  canPublish(m) || (!!ownerDepartment && ownerDepartment === m.department);

export const draftId = (id: string) => (id.startsWith("drafts.") ? id : `drafts.${id}`);
export const publishedId = (id: string) => id.replace(/^drafts\./, "");

/** Document ids the portal may touch: Sanity's own ids, or ones it made. No dots except the drafts prefix. */
export function docId(raw: unknown): string {
  if (typeof raw !== "string" || !/^[A-Za-z0-9_-]{6,80}$/.test(raw)) throw new HttpError(404, "Not found.");
  return raw;
}

// ---- Images ----------------------------------------------------------------------------------------

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Detects the real type from the first bytes, not from the name or header. */
export function imageType(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

/**
 * True when a JPEG still carries an EXIF block (camera data, often GPS). The portal re-saves photos in the
 * browser first, which drops it; this refuses anything that skipped that step.
 */
export function jpegHasExif(b: Uint8Array): boolean {
  let i = 2;
  while (i + 4 < b.length && b[i] === 0xff) {
    const marker = b[i + 1];
    if (marker === 0xda || marker === 0xd9) return false; // image data starts: no more metadata blocks
    const len = (b[i + 2] << 8) | b[i + 3];
    if (marker === 0xe1 && String.fromCharCode(...b.slice(i + 4, i + 8)) === "Exif") return true;
    i += 2 + len;
  }
  return false;
}

/** PNG text and EXIF chunks can hold location too. */
export function pngHasMetadata(b: Uint8Array): boolean {
  let i = 8;
  while (i + 8 < b.length) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const type = String.fromCharCode(...b.slice(i + 4, i + 8));
    if (["eXIf", "tEXt", "iTXt", "zTXt"].includes(type)) return true;
    if (type === "IEND") return false;
    i += 12 + len;
  }
  return false;
}

/** Reads published website content without the token (the dataset is public), for the shared calendar. */
export async function publicQuery<T>(env: Env, query: string, params: Record<string, unknown> = {}, fetcher: typeof fetch = fetch): Promise<T> {
  const projectId = env.SANITY_PROJECT_ID?.trim() ?? "";
  if (!/^[a-z0-9]+$/.test(projectId)) throw new HttpError(503, "The website isn't connected (SANITY_PROJECT_ID is missing).");
  const url = new URL(`https://${projectId}.apicdn.sanity.io/${SANITY_API}/data/query/${env.SANITY_DATASET?.trim() || "production"}`);
  url.searchParams.set("query", query);
  url.searchParams.set("perspective", "published");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(`$${k}`, JSON.stringify(v));
  const res = await fetcher(url.toString());
  if (!res.ok) throw new HttpError(502, "The website's events couldn't be loaded.");
  return ((await res.json()) as { result: T }).result;
}
