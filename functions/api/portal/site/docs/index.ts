/**
 * GET  /api/portal/site/docs?section=… : the section's documents with draft, live and review state.
 * POST /api/portal/site/docs?section=… : { values } starts a new draft (events also get a web address and an owner).
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { fieldsFor, newKey } from "../../../../../server/content-types.ts";
import { draftId, sanityConfig, sanityMutate, sanityQuery } from "../../../../../server/sanity.ts";
import { sectionFrom } from "../../../../../server/site-docs.ts";
import { slugFor } from "../../../../../server/site.ts";
import { mayEdit } from "../../../../../server/site-store.ts";

type Row = { _id: string; title?: string; when?: string; status?: string; n?: number };

export const onRequestGet = portal(async ({ env, request, data }) => {
  const t = sectionFrom(request);
  const c = sanityConfig(env);
  const where = t.singleton
    ? `_id in [$id, "drafts." + $id]`
    : `_type == $type${t.fixed ? Object.keys(t.fixed).map((k) => ` && ${k} == $${k}`).join("") : ""}`;
  const order = t.dateField ? `order(coalesce(${t.dateField}, dates[0].startsAt) desc)` : "order(_updatedAt desc)";
  const rows = await sanityQuery<Row[]>(
    c,
    `*[${where}] | ${order}[0...500]{_id, "title": ${t.titleField}, "when": coalesce(${t.dateField ?? "_updatedAt"}, dates[0].startsAt), status, "n": count(dates)}`,
    { type: t.type, id: t.singleton ?? "", ...(t.fixed ?? {}) },
  );
  const [owners, reviews] = await env.DB.batch([
    env.DB.prepare("SELECT doc_id, department FROM site_owners"),
    env.DB.prepare("SELECT doc_id FROM site_reviews WHERE resolved_at IS NULL"),
  ]);
  const owner = new Map((owners.results as { doc_id: string; department: string }[]).map((o) => [o.doc_id, o.department]));
  const waiting = new Set((reviews.results as { doc_id: string }[]).map((r) => r.doc_id));
  const byId = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const id = r._id.replace(/^drafts\./, "");
    const isDraft = r._id.startsWith("drafts.");
    const prev = byId.get(id);
    const entry = { id, title: r.title || "(untitled)", when: r.when ?? null, status: r.status ?? null, dates: r.n ?? 0, live: !!prev?.live || !isDraft, draft: !!prev?.draft || isDraft, owner: owner.get(id) ?? null, inReview: waiting.has(id) };
    byId.set(id, isDraft || !prev ? entry : { ...prev, live: true });
  }
  const docs = [...byId.values()].map((d) => ({ ...d, canEdit: mayEdit(data.member, t, d.owner as string | null) }));
  return json({ docs });
});

export const onRequestPost = portal(async ({ env, request, data }) => {
  const t = sectionFrom(request);
  if (t.singleton) throw new HttpError(400, "This page already exists; open it to edit.");
  const member = data.member;
  const department = member.department ?? (member.role === "admin" ? "Executive" : null);
  if (t.edit === "owner" && !department) throw new HttpError(403, "Your profile needs a department before you can add events.");
  if (!mayEdit(member, t, department)) throw new HttpError(403, "You can't add these. Ask Communications or an admin.");
  const body = await readJson(request, 200_000);
  const values = fieldsFor(t, (body.values ?? {}) as Record<string, unknown>);
  const title = values[t.titleField];
  if (!title) throw new HttpError(400, "Fill in the name or title first.");
  const c = sanityConfig(env);
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  const doc: Record<string, unknown> = { _id: draftId(id), _type: t.type };
  for (const [k, v] of Object.entries(values)) if (v !== null && v !== false) doc[k] = v;
  if (t.type === "event") {
    let slug = slugFor(String(title), (values.startsAt as string) ?? (values.dates as { startsAt?: string }[] | null)?.[0]?.startsAt);
    if (await sanityQuery<number>(c, `count(*[_type == "event" && slug.current == $s])`, { s: slug })) slug = `${slug}-${newKey().slice(-4)}`.slice(0, 80);
    doc.slug = { _type: "slug", current: slug };
    doc.status ??= "scheduled";
  }
  await sanityMutate(c, [{ create: doc }]);
  await env.DB.batch([
    ...(t.edit === "owner" ? [env.DB.prepare("INSERT INTO site_owners (doc_id, department, created_by) VALUES (?1, ?2, ?3)").bind(id, department, member.email)] : []),
    audit(env.DB, member.email, "create_draft", `site:${t.type}`, null, { id, title }),
  ]);
  return json({ id }, 201);
});
