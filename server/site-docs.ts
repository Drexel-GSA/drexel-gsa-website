/** Shared helpers for /api/portal/site/docs: loading a document with its section checked, and the portal view. */
import { HttpError } from "./http.ts";
import { docId, publishedId, type SanityConfig } from "./sanity.ts";
import { sectionOf, toForm, type TypeSpec, typeById } from "./content-types.ts";
import { current, loadPair, mayEdit, mayPublish, ownerOf, type Pair, problems } from "./site-store.ts";
import type { D1Database, Member } from "./types.ts";

export function sectionFrom(request: Request) {
  return typeById(new URL(request.url).searchParams.get("section"));
}

/** Loads the document and makes sure it really belongs to the section named in the request. */
export async function loadInSection(c: SanityConfig, t: TypeSpec, rawId: unknown) {
  const id = t.singleton ?? docId(rawId);
  if (t.singleton && rawId !== t.singleton) throw new HttpError(404, "Not found.");
  const pair = await loadPair(c, id);
  const doc = current(pair);
  if (doc && sectionOf(doc)?.id !== t.id) throw new HttpError(404, "Not found.");
  if (!doc && !t.singleton) throw new HttpError(404, "Not found.");
  return { id, pair };
}

export async function view(db: D1Database, member: Member, t: TypeSpec, id: string, pair: Pair) {
  const doc = current(pair);
  const owner = t.edit === "owner" ? await ownerOf(db, id) : null;
  const review = await db.prepare("SELECT id, note FROM site_reviews WHERE doc_id = ?1 AND resolved_at IS NULL").bind(publishedId(id)).first<{ id: number; note: string | null }>();
  return {
    id: publishedId(id),
    rev: doc?._rev ?? null,
    hasDraft: !!pair.draft,
    isLive: !!pair.published,
    inReview: !!review,
    reviewId: review?.id ?? null,
    reviewNote: review?.note ?? null,
    owner,
    canEdit: mayEdit(member, t, owner),
    canPublish: mayPublish(member, t),
    problems: doc ? problems(doc) : [],
    slug: (doc?.slug as { current?: string } | undefined)?.current ?? null,
    values: Object.fromEntries(t.fields.map((f) => [f.name, toForm(f, doc?.[f.name])])),
  };
}
