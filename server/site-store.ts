/** Drafts, publishing and ownership for website documents edited from the portal. */
import { audit } from "./guard.ts";
import { HttpError } from "./http.ts";
import { canEditOwned, canPublish, draftId, publishedId, type SanityConfig, sanityMutate, sanityQuery } from "./sanity.ts";
import { notifyEmail } from "./notify.ts";
import { requiredProblems, sectionOf, type TypeSpec } from "./content-types.ts";
import { applyFields, eventProblems } from "./site.ts";
import type { D1Database, Member } from "./types.ts";

export type Doc = Record<string, unknown> & { _id: string; _type: string; _rev?: string };
export type Pair = { draft: Doc | null; published: Doc | null };

export const EDITABLE_TYPES = ["event", "boardTerm"] as const;
export type EditableType = (typeof EDITABLE_TYPES)[number];

export async function loadPair(c: SanityConfig, id: string): Promise<Pair> {
  const r = await sanityQuery<{ draft: Doc | null; published: Doc | null }>(c, `{"draft": *[_id == $d][0], "published": *[_id == $p][0]}`, {
    d: draftId(id),
    p: publishedId(id),
  });
  return { draft: r.draft ?? null, published: r.published ?? null };
}

export const current = (p: Pair) => p.draft ?? p.published;

export async function ownerOf(db: D1Database, id: string): Promise<string | null> {
  const row = await db.prepare("SELECT department FROM site_owners WHERE doc_id = ?1").bind(publishedId(id)).first<{ department: string }>();
  return row?.department ?? null;
}

/** Throws unless this member may edit this document. Board terms are admin-only. */
export async function assertCanEdit(db: D1Database, member: Member, type: string, id: string) {
  if (type === "boardTerm") {
    if (member.role !== "admin") throw new HttpError(403, "Only admins can change the board on the About page.");
    return;
  }
  if (!canEditOwned(member, await ownerOf(db, id))) {
    throw new HttpError(403, "You can edit your own department's events. Ask Communications to change this one.");
  }
}

/**
 * Saves checked fields into the draft. `rev` is the version the person started from; if the document moved on
 * since (someone else saved, or edited in Studio), Sanity refuses and the portal asks them to reload.
 */
export async function saveDraft(c: SanityConfig, pair: Pair, id: string, type: EditableType, fields: Record<string, unknown>, rev: string | null) {
  const base = current(pair);
  if (base && base._type !== type) throw new HttpError(400, "That isn't a document of this kind.");
  if (rev !== null && base?._rev && base._rev !== rev) {
    throw new HttpError(409, "Someone else changed this since you opened it. Reload to see their changes.");
  }
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    if (v === null || v === false) unset.push(k);
    else set[k] = v;
  }
  if (pair.draft) {
    const patch: Record<string, unknown> = { id: pair.draft._id };
    if (pair.draft._rev) patch.ifRevisionID = pair.draft._rev;
    if (Object.keys(set).length) patch.set = set;
    if (unset.length) patch.unset = unset;
    await sanityMutate(c, [{ patch }]);
  } else {
    const doc = applyFields({ ...(pair.published ?? { _type: type }), _id: draftId(id) } as Doc, fields);
    delete doc._rev;
    delete doc._createdAt;
    delete doc._updatedAt;
    await sanityMutate(c, [{ create: doc }]);
  }
}

export function problems(doc: Doc): string[] {
  const section = sectionOf(doc);
  if (!section) return ["This kind of page can't be published from the portal."];
  const p = requiredProblems(section, doc);
  if (doc._type === "event") p.push(...eventProblems(doc).filter((x) => !/name|summary/.test(x)));
  return p;
}

/** Who may edit a section's documents. Events also follow department ownership. */
export function mayEdit(member: Member, t: TypeSpec, owner: string | null) {
  if (t.edit === "admins") return member.role === "admin";
  if (t.edit === "publishers") return canPublish(member);
  if (t.edit === "owner") return canEditOwned(member, owner);
  return true;
}

export const mayPublish = (member: Member, t: TypeSpec) => (t.publish === "admins" ? member.role === "admin" : canPublish(member));

/** Copies the draft over the live version and removes the draft, in one transaction. */
export async function publish(c: SanityConfig, db: D1Database, member: Member, pair: Pair, rev: string | null) {
  const draft = pair.draft;
  if (!draft) throw new HttpError(400, "There are no unpublished changes.");
  const section = sectionOf(draft);
  if (!section || !mayPublish(member, section)) {
    throw new HttpError(403, section?.publish === "admins" ? "Only admins can publish this." : "Only Communications and admins can publish. Ask for a review instead.");
  }
  if (section.twoAdmins) {
    // The constitution needs a second pair of eyes: whoever saved the last change can't also publish it.
    const last = await db
      .prepare("SELECT actor_email FROM audit_log WHERE action IN ('save_draft', 'create_draft') AND entity = ?1 AND detail LIKE ?2 ORDER BY id DESC LIMIT 1")
      .bind(`site:${draft._type}`, `%"id":"${publishedId(draft._id)}"%`)
      .first<{ actor_email: string }>();
    if (last && last.actor_email === member.email) throw new HttpError(403, "A second admin has to publish changes to the constitution and bylaws. Ask another admin to review it.");
  }
  if (rev !== null && draft._rev !== rev) throw new HttpError(409, "The draft changed since you opened it. Reload, check it, then publish.");
  const issues = problems(draft);
  if (issues.length) throw new HttpError(400, `Fix these first: ${issues.join(" ")}`);
  const live: Doc = { ...draft, _id: publishedId(draft._id) };
  delete live._rev;
  delete live._createdAt;
  delete live._updatedAt;
  await sanityMutate(c, [{ createOrReplace: live }, { delete: { id: draft._id } }]);
  const asked = await db.prepare("SELECT requested_by FROM site_reviews WHERE doc_id = ?1 AND resolved_at IS NULL").bind(live._id).all<{ requested_by: string }>();
  const label = String(draft[section.titleField] ?? section.label);
  await db.batch([
    ...asked.results.map((r) => notifyEmail(db, r.requested_by, member.email, { kind: "published", title: `Published: ${label}`, body: `${member.name} put it live on the website.`, section: "website" })),
    db.prepare("UPDATE site_reviews SET resolved_at = strftime('%Y-%m-%dT%H:%M:%SZ','now'), resolved_by = ?1, outcome = 'published' WHERE doc_id = ?2 AND resolved_at IS NULL").bind(member.email, live._id),
    audit(db, member.email, "publish", `site:${draft._type}`, null, { id: live._id, title: draft.title ?? draft.academicYear ?? null }),
  ]);
}

export async function discard(c: SanityConfig, db: D1Database, member: Member, pair: Pair) {
  if (!pair.draft) return;
  await sanityMutate(c, [{ delete: { id: pair.draft._id } }]);
  const asked = await db.prepare("SELECT requested_by FROM site_reviews WHERE doc_id = ?1 AND resolved_at IS NULL").bind(publishedId(pair.draft._id)).all<{ requested_by: string }>();
  await db.batch([
    ...asked.results.map((r) => notifyEmail(db, r.requested_by, member.email, { kind: "discarded", title: `Draft discarded: ${String(pair.draft!.title ?? pair.draft!.academicYear ?? "website change")}`, body: `${member.name} threw away the unpublished changes. The live version is unchanged.`, section: "website" })),
    db.prepare("UPDATE site_reviews SET resolved_at = strftime('%Y-%m-%dT%H:%M:%SZ','now'), resolved_by = ?1, outcome = 'discarded' WHERE doc_id = ?2 AND resolved_at IS NULL").bind(member.email, publishedId(pair.draft._id)),
    audit(db, member.email, "discard_draft", `site:${pair.draft._type}`, null, { id: publishedId(pair.draft._id) }),
  ]);
}

/** Fields the portal shows and edits, so the browser never receives the whole raw document. */
export function eventView(p: Pair, owner: string | null, member: Member) {
  const d = current(p)!;
  return {
    id: publishedId(d._id),
    rev: d._rev ?? null,
    hasDraft: !!p.draft,
    isLive: !!p.published,
    owner,
    canEdit: canEditOwned(member, owner),
    canPublish: canPublish(member),
    problems: eventProblems(d),
    doc: {
      title: d.title ?? "",
      slug: (d.slug as { current?: string } | undefined)?.current ?? "",
      summary: d.summary ?? "",
      category: d.category ?? "",
      department: d.department ?? "",
      status: d.status ?? "scheduled",
      previousStartsAt: d.previousStartsAt ?? null,
      dateTentative: !!d.dateTentative,
      startsAt: d.startsAt ?? null,
      endsAt: d.endsAt ?? null,
      modality: d.modality ?? "",
      venue: d.venue ?? "",
      onlineDetails: d.onlineDetails ?? "",
      accessibility: d.accessibility ?? "",
      eligibility: d.eligibility ?? "",
      cost: d.cost ?? "",
      registrationUrl: d.registrationUrl ?? "",
      soldOut: !!d.soldOut,
      registrationOpensAt: d.registrationOpensAt ?? null,
      registrationClosesAt: d.registrationClosesAt ?? null,
      image: (() => {
        const img = d.image as { asset?: { _ref?: string }; alt?: string; credit?: string } | undefined;
        return img?.asset?._ref ? { assetId: img.asset._ref, alt: img.alt ?? "", credit: img.credit ?? "" } : null;
      })(),
      dates: ((d.dates as Record<string, unknown>[] | undefined) ?? []).map((x) => ({
        _key: x._key,
        startsAt: x.startsAt ?? null,
        endsAt: x.endsAt ?? null,
        status: x.status ?? "scheduled",
        previousStartsAt: x.previousStartsAt ?? null,
        dateTentative: !!x.dateTentative,
        venue: x.venue ?? "",
        note: x.note ?? "",
        registrationUrl: x.registrationUrl ?? "",
        soldOut: !!x.soldOut,
      })),
    },
  };
}
