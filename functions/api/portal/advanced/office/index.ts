import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { date, int, oneOf, str } from "../../../../../server/advanced/validate.ts";
import { KINDS, OPEN, SPACES, termEnd } from "../../../../../web/components/portal-advanced/office-rules.ts";

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
const ROWS =
  "SELECT o.*, m.name AS member_name, m.active AS member_active FROM office_access o JOIN members m ON m.id = o.member_id ";

/**
 * GET /api/portal/office: admins see everyone's office access; everyone else sees only their own.
 * ?member_id= narrows the list to one person.
 */
export const onRequestGet = portal(async ({ env, request, data }) => {
  const admin = data.member.role === "admin";
  const asked = new URL(request.url).searchParams.get("member_id");
  if (asked && !/^\d+$/.test(asked)) throw new HttpError(400, "member_id must be a number.");
  const memberId = admin ? (asked ? Number(asked) : null) : data.member.id;
  if (!admin && asked && Number(asked) !== data.member.id) throw new HttpError(403, "You can only see your own office access.");
  const { results } = await env.DB.prepare(
    ROWS + (memberId ? "WHERE o.member_id = ?1 " : "") + "ORDER BY o.closed_at IS NOT NULL, o.closed_at DESC, m.name, o.space",
  )
    .bind(...(memberId ? [memberId] : []))
    .all();
  return json({ rows: results, spaces: SPACES, review_on: termEnd(today()) });
});

/**
 * POST /api/portal/office: { space, reason?, member_id?, ... }
 * Anyone can request access for themselves. Admins can also record access someone already holds
 * (status "active", with kind, key_number and review_on), for anyone on the board.
 */
export const onRequestPost = portal(async ({ env, request, data }) => {
  const admin = data.member.role === "admin";
  const body = await readJson(request);
  const memberId = int(body, "member_id", { min: 1, max: 1e9 }) ?? data.member.id;
  if (!admin && memberId !== data.member.id) throw new HttpError(403, "You can only ask for office access for yourself.");
  const space = str(body, "space", { max: 80, required: true })!;
  const reason = str(body, "reason", { max: 500 });
  const status = admin ? (oneOf(body, "status", ["requested", "active"] as const) ?? "requested") : "requested";
  const kind = admin ? (oneOf(body, "kind", KINDS) ?? "card") : "card";
  const keyNumber = admin ? str(body, "key_number", { max: 40 }) : null;
  const notes = admin ? str(body, "notes", { max: 500 }) : null;
  const reviewOn = status === "active" ? (date(body, "review_on") ?? termEnd(today())) : null;

  const member = await env.DB.prepare("SELECT id, active FROM members WHERE id = ?1").bind(memberId).first<{ active: number }>();
  if (!member) throw new HttpError(404, "That person isn't on the roster.");
  if (!member.active) throw new HttpError(409, "That person has left the board.");
  const open = await env.DB.prepare(`SELECT status FROM office_access WHERE member_id = ?1 AND space = ?2 COLLATE NOCASE AND status IN (${OPEN.map((s) => `'${s}'`).join(", ")})`)
    .bind(memberId, space)
    .first<{ status: string }>();
  if (open) throw new HttpError(409, open.status === "requested" ? `There is already a request for ${space}.` : `Access to ${space} is already recorded.`);

  const by = data.member.email;
  const [created] = await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO office_access (member_id, space, kind, status, key_number, review_on, reason, notes, requested_by, granted_at, granted_by) " +
        "VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, CASE WHEN ?4 = 'active' THEN strftime('%Y-%m-%dT%H:%M:%SZ', 'now') END, CASE WHEN ?4 = 'active' THEN ?9 END) RETURNING id",
    ).bind(memberId, space, kind, status, keyNumber, reviewOn, reason, notes, by),
    audit(env.DB, by, status === "active" ? "record" : "request", "office_access", null, { member_id: memberId, space, kind, key_number: keyNumber }),
  ]);
  return json({ id: (created.results[0] as { id: number }).id }, 201);
});
