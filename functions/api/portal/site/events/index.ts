/**
 * GET  /api/portal/site/events : website events, newest first, with draft and ownership state.
 * POST /api/portal/site/events : { ...fields } creates a draft event owned by the creator's department.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { canPublish, draftId, sanityConfig, sanityMutate, sanityQuery } from "../../../../../server/sanity.ts";
import { eventFields, slugFor } from "../../../../../server/site.ts";
import { applyFields } from "../../../../../server/site.ts";

type Row = { _id: string; _rev: string; title?: string; startsAt?: string; status?: string; firstDate?: string; dateCount?: number };

export const onRequestGet = portal(async ({ env, data }) => {
  const c = sanityConfig(env);
  const rows = await sanityQuery<Row[]>(
    c,
    `*[_type == "event"] | order(coalesce(startsAt, dates[0].startsAt) desc)[0...400]{_id, _rev, title, startsAt, status, "firstDate": dates[0].startsAt, "dateCount": count(dates)}`,
  );
  const { results: owners } = await env.DB.prepare("SELECT doc_id, department FROM site_owners").all<{ doc_id: string; department: string }>();
  const owner = new Map(owners.map((o) => [o.doc_id, o.department]));
  const byId = new Map<string, { id: string; title: string; when: string | null; status: string; dates: number; live: boolean; draft: boolean; owner: string | null }>();
  for (const r of rows) {
    const id = r._id.replace(/^drafts\./, "");
    const prev = byId.get(id);
    const isDraft = r._id.startsWith("drafts.");
    const entry = {
      id,
      title: r.title ?? "(untitled)",
      when: r.startsAt ?? r.firstDate ?? null,
      status: r.status ?? "scheduled",
      dates: r.dateCount ?? 0,
      live: (prev?.live ?? false) || !isDraft,
      draft: (prev?.draft ?? false) || isDraft,
      owner: owner.get(id) ?? null,
    };
    // Show the draft's title and dates when there is one: that's what people are working on.
    byId.set(id, isDraft || !prev ? entry : { ...prev, live: true });
  }
  const member = data.member;
  const events = [...byId.values()].map((e) => ({ ...e, canEdit: canPublish(member) || (!!e.owner && e.owner === member.department) }));
  const { results: reviews } = await env.DB.prepare("SELECT doc_id FROM site_reviews WHERE resolved_at IS NULL").all<{ doc_id: string }>();
  const waiting = new Set(reviews.map((r) => r.doc_id));
  return json({ events: events.map((e) => ({ ...e, inReview: waiting.has(e.id) })), canPublish: canPublish(member) });
});

export const onRequestPost = portal(async ({ env, request, data }) => {
  const member = data.member;
  const department = member.department ?? (member.role === "admin" ? "Executive" : null);
  if (!department) throw new HttpError(403, "Your profile needs a department before you can add events.");
  const fields = eventFields(await readJson(request, 40_000));
  if (!fields.title) throw new HttpError(400, "Give the event a name first.");
  const c = sanityConfig(env);
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  let slug = slugFor(fields.title, fields.startsAt ?? fields.dates?.[0]?.startsAt);
  const taken = await sanityQuery<number>(c, `count(*[_type == "event" && slug.current == $s])`, { s: slug });
  if (taken) slug = `${slug}-${id.slice(0, 4)}`.slice(0, 80);
  const doc = applyFields({ _id: draftId(id), _type: "event", slug: { _type: "slug", current: slug }, status: "scheduled" }, fields);
  await sanityMutate(c, [{ create: doc }]);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO site_owners (doc_id, department, created_by) VALUES (?1, ?2, ?3)").bind(id, department, member.email),
    audit(env.DB, member.email, "create_draft", "site:event", null, { id, title: fields.title }),
  ]);
  return json({ id }, 201);
});
