/**
 * Board motions and ballots. Motions close by themselves: whenever motions are read or a vote is cast, any open
 * motion past its deadline, or that everyone has voted on, is counted and closed. A passed appointment adds the
 * person to the roster (and marks their application accepted); nobody has to copy anything across.
 */
import { audit } from "./guard.ts";
import { HttpError } from "./http.ts";
import { PERMANENT_ADMIN } from "./members.ts";
import type { D1Database, D1PreparedStatement, Member } from "./types.ts";
import { everyoneVoted, minutesLine, outcome, type Choice, type Rule, type Tally } from "../web/components/portal/vote-rules.ts";

export type MotionRow = {
  id: number;
  kind: string;
  title: string;
  details: string | null;
  refs: string | null;
  rule: Rule;
  secret: number;
  subject_member_id: number | null;
  application_id: number | null;
  appoint_name: string | null;
  appoint_email: string | null;
  appoint_department: string | null;
  appoint_title: string | null;
  eligible: number;
  s_yes: number;
  s_no: number;
  s_abstain: number;
  status: "open" | "closed" | "withdrawn";
  result: "passed" | "failed" | "tie" | null;
  result_reason: string | null;
  tiebreak: "passed" | "failed" | null;
  final_yes: number | null;
  final_no: number | null;
  final_abstain: number | null;
  closes_at: string;
  created_by: string;
  created_at: string;
  closed_at: string | null;
};

const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** Everyone active on the board, except the GSA's shared account and the person a removal is about. */
export async function voters(db: D1Database, exclude: number | null) {
  const { results } = await db
    .prepare("SELECT id FROM members WHERE active = 1 AND lower(email) <> ?1 AND id IS NOT ?2 ORDER BY id")
    .bind(PERMANENT_ADMIN, exclude)
    .all<{ id: number }>();
  return results.map((r) => r.id);
}

export async function tallyOf(db: D1Database, m: MotionRow): Promise<Tally & { cast: number }> {
  const cast = (await db.prepare("SELECT COUNT(*) AS n FROM motion_ballots WHERE motion_id = ?1 AND cast_at IS NOT NULL").bind(m.id).first<{ n: number }>())?.n ?? 0;
  if (m.secret) return { yes: m.s_yes, no: m.s_no, abstain: m.s_abstain, cast };
  const { results } = await db.prepare("SELECT choice, COUNT(*) AS n FROM motion_ballots WHERE motion_id = ?1 AND choice IS NOT NULL GROUP BY choice").bind(m.id).all<{ choice: Choice; n: number }>();
  const t = { yes: 0, no: 0, abstain: 0, cast };
  for (const r of results) t[r.choice] = r.n;
  return t;
}

/** Puts a passed appointment into effect: the person joins (or rejoins) the roster with their department and title. */
async function appoint(db: D1Database, m: MotionRow): Promise<D1PreparedStatement[]> {
  if (!m.appoint_email || !m.appoint_name) return [];
  const existing = await db.prepare("SELECT id, active FROM members WHERE email = ?1").bind(m.appoint_email).first<{ id: number; active: number }>();
  const steps: D1PreparedStatement[] = existing
    ? [
        db
          .prepare("UPDATE members SET active = 1, offboarded_at = NULL, department = COALESCE(?2, department), title = COALESCE(?3, title), updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1")
          .bind(existing.id, m.appoint_department, m.appoint_title),
      ]
    : [db.prepare("INSERT INTO members (email, name, role, department, title) VALUES (?1, ?2, 'officer', ?3, ?4)").bind(m.appoint_email, m.appoint_name, m.appoint_department, m.appoint_title)];
  steps.push(audit(db, "board vote", "appoint", "member", existing?.id ?? null, { motion: m.id, department: m.appoint_department, title: m.appoint_title }));
  if (m.application_id) {
    steps.push(
      db
        .prepare("UPDATE applications SET status = 'accepted', decided_at = ?2, member_id = (SELECT id FROM members WHERE email = ?3), updated_at = ?2 WHERE id = ?1")
        .bind(m.application_id, now(), m.appoint_email),
    );
  }
  return steps;
}

/** What a final result does: an appointment that passed takes effect; one that failed declines the application. */
async function effects(db: D1Database, m: MotionRow, final: "passed" | "failed" | "tie") {
  if (m.kind !== "appointment") return [];
  if (final === "passed") return appoint(db, m);
  if (final === "failed" && m.application_id) return [db.prepare("UPDATE applications SET status = 'declined', decided_at = ?2, updated_at = ?2 WHERE id = ?1 AND status = 'nominated'").bind(m.application_id, now())];
  return [];
}

/** Counts and closes every open motion that is past its deadline or that everyone has voted on. */
export async function settle(db: D1Database, at = now()) {
  const { results } = await db.prepare("SELECT * FROM motions WHERE status = 'open'").all<MotionRow>();
  for (const m of results) {
    const t = await tallyOf(db, m);
    if (m.closes_at > at && !everyoneVoted(t.cast, m.eligible)) continue;
    await closeMotion(db, m, t, "deadline");
  }
}

export async function closeMotion(db: D1Database, m: MotionRow, t: Tally, by: string) {
  const o = outcome(m.rule, t, m.eligible);
  await db.batch([
    db
      .prepare("UPDATE motions SET status = 'closed', result = ?2, result_reason = ?3, final_yes = ?4, final_no = ?5, final_abstain = ?6, closed_at = ?7 WHERE id = ?1 AND status = 'open'")
      .bind(m.id, o.result, o.reason, t.yes, t.no, t.abstain, now()),
    audit(db, by === "deadline" ? "board vote" : by, "close", "motion", m.id, { result: o.result, yes: t.yes, no: t.no, abstain: t.abstain, eligible: m.eligible }),
    ...(await effects(db, m, o.result)),
  ]);
}

/** The Advisory Board's decision on a tie (§3.10), recorded by an admin. */
export async function breakTie(db: D1Database, m: MotionRow, decision: "passed" | "failed", actor: string) {
  if (m.status !== "closed" || m.result !== "tie" || m.tiebreak) throw new HttpError(409, "Only a tied motion can have its tie broken, once.");
  await db.batch([
    db.prepare("UPDATE motions SET tiebreak = ?2 WHERE id = ?1").bind(m.id, decision),
    audit(db, actor, "tiebreak", "motion", m.id, { decision }),
    ...(await effects(db, m, decision)),
  ]);
}

export async function motionById(db: D1Database, id: number) {
  const m = await db.prepare("SELECT * FROM motions WHERE id = ?1").bind(id).first<MotionRow>();
  if (!m) throw new HttpError(404, "That motion doesn't exist.");
  return m;
}

/** Records a ballot. Secret ballots count once and can't be changed; recorded votes can change until the motion closes. */
export async function castVote(db: D1Database, m: MotionRow, me: Member, choice: Choice) {
  if (m.status !== "open" || m.closes_at <= now()) throw new HttpError(409, "Voting on this motion has closed.");
  const ballot = await db.prepare("SELECT cast_at FROM motion_ballots WHERE motion_id = ?1 AND member_id = ?2").bind(m.id, me.id).first<{ cast_at: string | null }>();
  if (!ballot) throw new HttpError(403, m.subject_member_id === me.id ? "This motion is about you, so you don't vote on it." : "You weren't on the board when this motion opened, so you can't vote on it.");
  if (m.secret) {
    if (ballot.cast_at) throw new HttpError(409, "You've already voted. Secret ballots can't be changed.");
    const column = { yes: "s_yes", no: "s_no", abstain: "s_abstain" }[choice];
    const [marked] = await db.batch([
      db.prepare("UPDATE motion_ballots SET cast_at = ?3 WHERE motion_id = ?1 AND member_id = ?2 AND cast_at IS NULL").bind(m.id, me.id, now()),
      db.prepare(`UPDATE motions SET ${column} = ${column} + (SELECT changes()) WHERE id = ?1`).bind(m.id),
    ]);
    if (!marked.meta.changes) throw new HttpError(409, "You've already voted. Secret ballots can't be changed.");
  } else {
    await db.prepare("UPDATE motion_ballots SET choice = ?3, cast_at = ?4 WHERE motion_id = ?1 AND member_id = ?2").bind(m.id, me.id, choice, now()).run();
  }
  await settle(db);
}

/** What one person sees of a motion: never how anyone voted on a secret ballot, and recorded votes only once it closes. */
export async function present(db: D1Database, m: MotionRow, me: Member, full = false) {
  const t = await tallyOf(db, m);
  const mine = await db.prepare("SELECT choice, cast_at FROM motion_ballots WHERE motion_id = ?1 AND member_id = ?2").bind(m.id, me.id).first<{ choice: Choice | null; cast_at: string | null }>();
  const subject = m.subject_member_id ? await db.prepare("SELECT name FROM members WHERE id = ?1").bind(m.subject_member_id).first<{ name: string }>() : null;
  const closed = m.status === "closed";
  const final = closed ? { yes: m.final_yes ?? 0, no: m.final_no ?? 0, abstain: m.final_abstain ?? 0 } : null;
  const out: Record<string, unknown> = {
    id: m.id,
    kind: m.kind,
    title: m.title,
    details: m.details,
    refs: m.refs,
    rule: m.rule,
    secret: Boolean(m.secret),
    status: m.status,
    closes_at: m.closes_at,
    closed_at: m.closed_at,
    created_by: m.created_by,
    created_at: m.created_at,
    eligible: m.eligible,
    cast: t.cast,
    result: m.result,
    result_reason: m.result_reason,
    tiebreak: m.tiebreak,
    tally: final,
    appoint: m.appoint_name ? { name: m.appoint_name, department: m.appoint_department, title: m.appoint_title } : null,
    subject: subject?.name ?? null,
    my: {
      can_vote: Boolean(mine) && m.status === "open",
      voted: Boolean(mine?.cast_at),
      choice: m.secret ? null : (mine?.choice ?? null),
      // Why someone has no ballot: the GSA's shared account, the person a removal is about, or joined after it opened.
      no_vote: mine ? null : me.email.toLowerCase() === PERMANENT_ADMIN ? "shared" : m.subject_member_id === me.id ? "subject" : "late",
    },
    minutes: closed && final ? minutesLine({ ...m, secret: Boolean(m.secret) }, final, m.eligible, { result: m.result!, tiebreak: m.tiebreak }) : null,
  };
  if (full) {
    const { results } = await db
      .prepare("SELECT mb.choice, mb.cast_at, me.name FROM motion_ballots mb JOIN members me ON me.id = mb.member_id WHERE mb.motion_id = ?1 ORDER BY me.name")
      .bind(m.id)
      .all<{ choice: Choice | null; cast_at: string | null; name: string }>();
    // Who voted is shown to everyone; how, only for recorded votes after closing.
    out.ballots = results.map((b) => ({ name: b.name, voted: Boolean(b.cast_at), choice: !m.secret && closed ? b.choice : null }));
  }
  return out;
}
