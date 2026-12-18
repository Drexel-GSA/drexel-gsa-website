/**
 * GET  /api/portal/lounge : lounge bookings (past 2 weeks to 6 months ahead) and requests from other orgs.
 * POST /api/portal/lounge : { title, starts_at, ends_at, plan_id? } a GSA booking (Philadelphia local times). Any board member.
 */
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { clashes, easternToIso, isManager, LOUNGE_MAX_HOURS } from "../../../../server/inventory.ts";
import { int, str } from "../../../../server/validate.ts";

type Booking = { id: number; title: string; starts_at: string; ends_at: string; org_request_id: number | null; plan_id: number | null; booked_by: string };

export const onRequestGet = portal(async ({ env, data }) => {
  const manager = isManager(data.member);
  const [bookings, requests] = await Promise.all([
    env.DB.prepare("SELECT id, title, starts_at, ends_at, org_request_id, plan_id, booked_by FROM lounge_bookings WHERE canceled = 0 AND ends_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-14 days') ORDER BY starts_at LIMIT 300").all<Booking>(),
    // Only Student Life and admins see who asked (names and emails); everyone sees that a slot is taken.
    manager
      ? env.DB.prepare("SELECT * FROM org_requests WHERE status IN ('new', 'approved') OR created_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now','-60 days') ORDER BY status = 'new' DESC, starts_at LIMIT 200").all()
      : Promise.resolve({ results: [] }),
  ]);
  return json({ manager, bookings: bookings.results, requests: (requests.results as { items: string | null }[]).map((r) => ({ ...r, items: r.items ? JSON.parse(r.items) : [] })) });
});

export const onRequestPost = portal(async ({ env, request, data }) => {
  const b = await readJson(request, 2_000);
  const start = easternToIso(String(b.starts_at ?? ""));
  const end = easternToIso(String(b.ends_at ?? ""));
  if (!start || !end || Date.parse(end) <= Date.parse(start)) throw new HttpError(400, "Pick a start and an end after it.");
  if ((Date.parse(end) - Date.parse(start)) / 3_600_000 > LOUNGE_MAX_HOURS) throw new HttpError(400, `Book ${LOUNGE_MAX_HOURS} hours at most.`);
  const busy = await env.DB.prepare("SELECT title, starts_at, ends_at FROM lounge_bookings WHERE canceled = 0 AND starts_at < ?2 AND ends_at > ?1").bind(start, end).all<{ title: string; starts_at: string; ends_at: string }>();
  const hit = clashes(start, end, busy.results);
  if (hit.length) throw new HttpError(409, `The lounge is already booked then (${hit[0].title}).`);
  const r = await env.DB.prepare("INSERT INTO lounge_bookings (title, starts_at, ends_at, plan_id, booked_by) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING id")
    .bind(str(b, "title", { max: 150, required: true }), start, end, int(b, "plan_id", { min: 1, max: 1e9 }), data.member.email).first<{ id: number }>();
  await audit(env.DB, data.member.email, "book_lounge", "lounge_booking", r!.id).run();
  return json({ id: r!.id }, 201);
});
