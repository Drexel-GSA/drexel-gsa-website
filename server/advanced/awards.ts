/** Funding reviews on the server: who may do what, reading award details, and keeping Finance in step. */
import { toolLevel, moneyField } from "./finance.ts";
import { HttpError } from "./http.ts";
import type { D1Database, Member } from "./types.ts";
import { date, oneOf, str } from "./validate.ts";
import { checkScores, LEVELS } from "../../web/components/portal-advanced/award-rules.ts";
import { atLeast, type ToolLevel } from "../../web/components/portal-advanced/finance-rules.ts";

export type AwardRow = {
  id: number;
  program: string;
  year_label: string;
  infoready: string | null;
  status: string;
  reviewer_id: number | null;
  amount_cents: number | null;
  decided_on: string | null;
  spend_id: number | null;
};

/** The caller's level for funding reviews, and whether they are on a reviewer rota or have reviews assigned. */
export async function awardsAccess(db: D1Database, me: Member) {
  const level: ToolLevel = await toolLevel(db, me, "awards");
  const reviewer = !!(await db.prepare("SELECT 1 FROM awards WHERE reviewer_id = ?1 UNION SELECT 1 FROM award_reviewers WHERE member_id = ?1 LIMIT 1").bind(me.id).first());
  return { level, reviewer };
}

export function need(level: ToolLevel, want: ToolLevel) {
  if (!atLeast(level, want)) throw new HttpError(403, want === "manage" ? "Only Academic Affairs can change that." : "Only Academic Affairs can do that. Ask an admin for access in Manage → Tools.");
}

/** The details anyone who logs applications can set. */
export function detailFields(body: Record<string, unknown>, partial: boolean) {
  const out: Record<string, unknown> = {};
  const has = (k: string) => !partial || k in body;
  if (has("infoready")) out.infoready = str(body, "infoready", { max: 40 });
  if (has("received_on")) out.received_on = date(body, "received_on");
  if (has("review_due")) out.review_due = date(body, "review_due");
  if (has("requested")) out.requested_cents = moneyField(body, "requested", { max: 100_000 });
  if (has("college")) out.college = str(body, "college", { max: 120 });
  if (has("level")) out.level = oneOf(body, "level", LEVELS);
  if (has("conference")) out.conference = str(body, "conference", { max: 200 });
  if (has("location")) out.location = str(body, "location", { max: 120 });
  if (has("travel_start")) out.travel_start = date(body, "travel_start");
  if (has("travel_end")) out.travel_end = date(body, "travel_end");
  if (has("notes")) out.notes = str(body, "notes", { max: 1000 });
  for (const k of ["conference", "notes", "location"]) if (typeof out[k] === "string" && /@/.test(out[k] as string)) throw new HttpError(400, "Leave out emails and names: only anonymous details are kept here.");
  if (out.received_on === null && !partial) delete out.received_on;
  return out;
}

/** What a reviewer records after reviewing in InfoReady. */
export function reviewFields(body: Record<string, unknown>, cap: number) {
  const out: Record<string, unknown> = {};
  if ("scores" in body) {
    const s = checkScores(body.scores);
    if (typeof s === "string") throw new HttpError(400, s);
    out.scores = Object.keys(s).length ? JSON.stringify(s) : null;
  }
  if ("recommendation" in body) out.recommendation = oneOf(body, "recommendation", ["approve", "deny"] as const);
  if ("recommended" in body) {
    const c = moneyField(body, "recommended", { max: 100_000 });
    if (c !== null && cap && c > cap) throw new HttpError(400, `The most this program gives is $${(cap / 100).toLocaleString("en-US")}.`);
    out.recommended_cents = c;
  }
  if ("review_note" in body) {
    out.review_note = str(body, "review_note", { max: 1000 });
    if (typeof out.review_note === "string" && /@/.test(out.review_note)) throw new HttpError(400, "Leave out emails and names: only anonymous details are kept here.");
  }
  return out;
}

export async function yearSetting(db: D1Database, program: string, year: string) {
  return (await db.prepare("SELECT allocation_cents, cap_cents, budget_id FROM award_years WHERE program = ?1 AND year_label = ?2").bind(program, year).first<{ allocation_cents: number; cap_cents: number; budget_id: number | null }>()) ?? { allocation_cents: 0, cap_cents: 0, budget_id: null };
}

/**
 * An awarded application is approved spending on the program's Finance budget (Finance marks it paid). Anything else
 * takes that spending back off, unless Finance has already paid it. Returns a note when Finance needs to know.
 */
export async function syncSpend(db: D1Database, a: AwardRow, actor: string, label: string): Promise<string | null> {
  const setting = await yearSetting(db, a.program, a.year_label);
  const spend = a.spend_id ? await db.prepare("SELECT id, status, budget_id FROM fin_spend WHERE id = ?1").bind(a.spend_id).first<{ id: number; status: string; budget_id: number }>() : null;
  const item = `${label} award${a.infoready ? ` (InfoReady ${a.infoready})` : ""}`;
  if (a.status === "awarded" && a.amount_cents && setting.budget_id) {
    if (spend && spend.status !== "paid") {
      await db.prepare("UPDATE fin_spend SET amount_cents = ?2, item = ?3, budget_id = ?4, event_date = ?5, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1").bind(spend.id, a.amount_cents, item, setting.budget_id, a.decided_on).run();
      return null;
    }
    if (spend) return "Finance has already paid this award, so its amount in Finance wasn't changed.";
    const row = await db
      .prepare("INSERT INTO fin_spend (budget_id, status, requested_by, item, kind, amount_cents, event_date, decided_by, decided_at, notes) VALUES (?1, 'approved', ?2, ?3, 'Fund transfer', ?4, ?5, ?2, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), 'From Funding reviews (Academic Affairs). No student names are kept.') RETURNING id")
      .bind(setting.budget_id, actor, item, a.amount_cents, a.decided_on)
      .first<{ id: number }>();
    await db.prepare("UPDATE awards SET spend_id = ?2 WHERE id = ?1").bind(a.id, row!.id).run();
    return null;
  }
  if (spend) {
    if (spend.status === "paid") return "Finance has already paid this award: ask Finance to take it back off the budget.";
    await db.batch([db.prepare("DELETE FROM fin_spend WHERE id = ?1").bind(spend.id), db.prepare("UPDATE awards SET spend_id = NULL WHERE id = ?1").bind(a.id)]);
  }
  return null;
}
