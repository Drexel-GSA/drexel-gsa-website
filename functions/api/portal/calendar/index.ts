/**
 * GET /api/portal/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD
 * Published website events (each date of a repeating event separately), deadlines, event leads and tasks.
 */
import { HttpError, json, portal } from "../../../../server/http.ts";
import { publicQuery } from "../../../../server/sanity.ts";
import { isDate } from "../../../../server/validate.ts";

type Occ = { event_id: string; key: string | null; title: string; slug: string | null; status: string; startsAt: string; endsAt: string | null; venue: string | null };
type Ev = { _id: string; title: string; slug?: string; status?: string; startsAt?: string; endsAt?: string; venue?: string; dates?: { _key: string; startsAt?: string; endsAt?: string; status?: string; venue?: string }[] };

export const onRequestGet = portal(async ({ env, request }) => {
  const u = new URL(request.url);
  const from = u.searchParams.get("from") ?? "";
  const to = u.searchParams.get("to") ?? "";
  if (!isDate(from) || !isDate(to) || to < from || Date.parse(to) - Date.parse(from) > 400 * 864e5) throw new HttpError(400, "Pick a range of up to about a year.");
  const start = `${from}T00:00:00Z`;
  const end = `${to}T23:59:59Z`;
  let warning: string | null = null;
  let events: Ev[] = [];
  try {
    events = await publicQuery<Ev[]>(
      env,
      `*[_type == "event" && ((startsAt >= $start && startsAt <= $end) || count(dates[startsAt >= $start && startsAt <= $end]) > 0)]{_id, title, "slug": slug.current, status, startsAt, endsAt, venue, dates[]{_key, startsAt, endsAt, status, venue}}`,
      { start, end },
    );
  } catch (e) {
    warning = e instanceof Error ? e.message : "Website events couldn't be loaded.";
  }
  const occurrences: Occ[] = events.flatMap((e): Occ[] =>
    e.dates?.length
      ? e.dates.filter((d) => d.startsAt && d.startsAt >= start && d.startsAt <= end).map((d) => ({ event_id: e._id, key: d._key, title: e.title, slug: e.slug ?? null, status: d.status ?? "scheduled", startsAt: d.startsAt!, endsAt: d.endsAt ?? null, venue: d.venue ?? e.venue ?? null }))
      : e.startsAt ? [{ event_id: e._id, key: null, title: e.title, slug: e.slug ?? null, status: e.status ?? "scheduled", startsAt: e.startsAt, endsAt: e.endsAt ?? null, venue: e.venue ?? null }] : [],
  );
  const ids = [...new Set(occurrences.map((o) => o.event_id))];
  const marks = ids.map((_, i) => `?${i + 1}`).join(",") || "''";
  const [leads, tasks, deadlines, owners] = await env.DB.batch([
    env.DB.prepare(`SELECT l.event_id, m.id AS member_id, m.name, m.department FROM event_leads l JOIN members m ON m.id = l.member_id WHERE l.event_id IN (${marks})`).bind(...ids),
    env.DB.prepare(`SELECT t.*, m.name AS owner_name FROM event_tasks t LEFT JOIN members m ON m.id = t.owner_member_id WHERE t.event_id IN (${marks}) ORDER BY t.done_at IS NOT NULL, t.due_on`).bind(...ids),
    env.DB.prepare("SELECT * FROM deadlines WHERE due_on BETWEEN ?1 AND ?2 ORDER BY due_on").bind(from, to),
    env.DB.prepare(`SELECT doc_id, department FROM site_owners WHERE doc_id IN (${marks})`).bind(...ids),
  ]);
  const owner = new Map((owners.results as { doc_id: string; department: string }[]).map((o) => [o.doc_id, o.department]));
  return json({ events: occurrences.map((o) => ({ ...o, owner: owner.get(o.event_id) ?? null })), leads: leads.results, tasks: tasks.results, deadlines: deadlines.results, warning });
});
