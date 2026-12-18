import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { bool, email, int, str } from "../../../../server/validate.ts";
import { present, settle, voters, type MotionRow } from "../../../../server/votes.ts";
import { defaultClose, isMotionKind, isRule, kindOf, secretByDefault } from "../../../../web/components/portal/vote-rules.ts";

/** GET /api/portal/motions : open motions first, then the 30 most recent closed ones. Closes any that are due first. */
export const onRequestGet = portal(async ({ env, data }) => {
  await settle(env.DB);
  const { results } = await env.DB.prepare(
    "SELECT * FROM (SELECT * FROM motions WHERE status = 'open' ORDER BY closes_at) UNION ALL SELECT * FROM (SELECT * FROM motions WHERE status <> 'open' ORDER BY COALESCE(closed_at, created_at) DESC LIMIT 30)",
  ).all<MotionRow>();
  const motions = [];
  for (const m of results) motions.push(await present(env.DB, m, data.member));
  return json({ motions });
});

/**
 * POST (admin) { kind, title, details?, refs?, rule?, secret?, closes_at?, subject_member_id?, application_id?,
 * appoint_name?, appoint_email?, appoint_department?, appoint_title? }: opens a motion. Everyone active on the
 * board at this moment may vote, except the GSA's shared account and, for a removal, the person in question.
 */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request);
  if (!isMotionKind(body.kind)) throw new HttpError(400, "Choose what kind of motion this is.");
  const kind = body.kind;
  if (body.rule !== undefined && !isRule(body.rule)) throw new HttpError(400, "Choose how the motion is decided.");
  const rule = (body.rule as string | undefined) ?? kindOf(kind).rule;
  const secret = bool(body, "secret") ?? secretByDefault(kind);
  const refs = str(body, "refs", { max: 500 });
  if (refs && !refs.split(",").every((r) => /^[a-z0-9-]{1,60}\/[a-z0-9.-]{1,64}$/.test(r.trim()))) throw new HttpError(400, "Sections must look like gsa-bylaws-and-constitution/4.4.");
  const closesAt = str(body, "closes_at", { max: 40 }) ?? defaultClose();
  const closes = Date.parse(closesAt);
  if (!Number.isFinite(closes) || closes < Date.now() + 5 * 60_000 || closes > Date.now() + 31 * 864e5) throw new HttpError(400, "Set a deadline between five minutes and a month from now.");

  let subject: number | null = null;
  let appoint = { name: null as string | null, email: null as string | null, department: null as string | null, title: null as string | null };
  let applicationId: number | null = null;
  if (kind === "removal") {
    subject = int(body, "subject_member_id", { min: 1, max: 1e9, required: true });
    const who = await env.DB.prepare("SELECT id FROM members WHERE id = ?1 AND active = 1").bind(subject).first();
    if (!who) throw new HttpError(400, "Choose the board member this removal is about.");
  }
  if (kind === "appointment") {
    applicationId = int(body, "application_id", { min: 1, max: 1e9 });
    if (applicationId) {
      const a = await env.DB.prepare("SELECT name, email, department FROM applications WHERE id = ?1 AND status IN ('new', 'invited', 'interviewed')").bind(applicationId).first<{ name: string; email: string; department: string | null }>();
      if (!a) throw new HttpError(409, "That application can't be put to a vote (it's already nominated or decided).");
      appoint = { name: a.name, email: a.email, department: str(body, "appoint_department", { max: 100 }) ?? a.department, title: str(body, "appoint_title", { max: 100 }) };
    } else {
      appoint = { name: str(body, "appoint_name", { max: 100, required: true }), email: email(body, "appoint_email", true), department: str(body, "appoint_department", { max: 100 }), title: str(body, "appoint_title", { max: 100 }) };
    }
  }
  const title = str(body, "title", { max: 200 }) ?? (appoint.name ? `Appoint ${appoint.name}${appoint.title ? ` as ${appoint.title}` : ""}${appoint.department ? `, ${appoint.department}` : ""}` : null);
  if (!title) throw new HttpError(400, "Give the motion a title: the question the board is voting on.");

  const ids = await voters(env.DB, subject);
  if (!ids.length) throw new HttpError(409, "There's nobody on the board to vote yet.");
  const created = await env.DB.prepare(
    `INSERT INTO motions (kind, title, details, refs, rule, secret, subject_member_id, application_id, appoint_name, appoint_email, appoint_department, appoint_title, eligible, closes_at, created_by)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15) RETURNING *`,
  )
    .bind(kind, title, str(body, "details", { max: 5000 }), refs, rule, secret ? 1 : 0, subject, applicationId, appoint.name, appoint.email, appoint.department, appoint.title, ids.length, new Date(closes).toISOString().replace(/\.\d{3}Z$/, "Z"), data.member.email)
    .first<MotionRow>();
  const m = created!;
  await env.DB.batch([
    ...ids.map((id) => env.DB.prepare("INSERT INTO motion_ballots (motion_id, member_id) VALUES (?1, ?2)").bind(m.id, id)),
    ...(applicationId ? [env.DB.prepare("UPDATE applications SET status = 'nominated', motion_id = ?2, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1").bind(applicationId, m.id)] : []),
    audit(env.DB, data.member.email, "open", "motion", m.id, { kind, rule, secret, eligible: ids.length }),
  ]);
  return json({ motion: await present(env.DB, m, data.member) }, 201);
});
