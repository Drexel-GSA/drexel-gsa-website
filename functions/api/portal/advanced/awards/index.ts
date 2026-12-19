import { audit } from "../../../../../server/advanced/guard.ts";
import { awardsAccess, detailFields, need, yearSetting } from "../../../../../server/advanced/awards.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { easternToday } from "../../../../../web/components/portal-advanced/api.ts";
import { isProgram, nextReviewer, PROGRAMS } from "../../../../../web/components/portal-advanced/award-rules.ts";
import { atLeast, fiscalLabel, fiscalRange } from "../../../../../web/components/portal-advanced/finance-rules.ts";
import { int } from "../../../../../server/advanced/validate.ts";

const COLS = "a.*, m.name AS reviewer_name";

/**
 * GET /api/portal/awards?year=FY27 : one fiscal year of funding reviews. Everyone with at least "see" gets every
 * application (no names are stored); a reviewer without access gets only their own. ?mine=1 : my open reviews (Home).
 */
export const onRequestGet = portal(async ({ env, data, request }) => {
  const me = data.member;
  const url = new URL(request.url);
  if (url.searchParams.get("mine")) {
    const r = await env.DB.prepare(`SELECT ${COLS} FROM awards a LEFT JOIN members m ON m.id = a.reviewer_id WHERE a.reviewer_id = ?1 AND a.status = 'review' ORDER BY a.review_due`).bind(me.id).all();
    return json({ awards: r.results });
  }
  const { level, reviewer } = await awardsAccess(env.DB, me);
  if (!atLeast(level, "see") && !reviewer) throw new HttpError(403, "Funding reviews are run by Academic Affairs. Ask an admin for access in Manage → Tools.");
  const today = easternToday();
  const year = /^FY\d{2}$/.test(url.searchParams.get("year") ?? "") ? url.searchParams.get("year")! : fiscalLabel(today);
  const labels = (await env.DB.prepare("SELECT year_label FROM award_years UNION SELECT year_label FROM awards").all<{ year_label: string }>()).results.map((r) => r.year_label);
  const years = [...new Set([...labels, fiscalLabel(today), year])].sort().reverse();
  const all = atLeast(level, "see");
  const awards = (await env.DB.prepare(`SELECT ${COLS} FROM awards a LEFT JOIN members m ON m.id = a.reviewer_id WHERE a.year_label = ?1 ${all ? "" : "AND a.reviewer_id = ?2"} ORDER BY CASE a.status WHEN 'review' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END, COALESCE(a.review_due, a.received_on) ${"DESC"}, a.id DESC`).bind(year, ...(all ? [] : [me.id])).all()).results;
  const programs = [];
  for (const p of PROGRAMS) {
    const s = await yearSetting(env.DB, p.key, year);
    const budget = s.budget_id ? await env.DB.prepare("SELECT b.id, b.name, b.allocated_cents, y.label FROM fin_budgets b JOIN fin_years y ON y.id = b.year_id WHERE b.id = ?1").bind(s.budget_id).first() : null;
    programs.push({ key: p.key, ...s, budget });
  }
  const rota = (await env.DB.prepare("SELECT r.program, r.member_id AS id, m.name, m.department FROM award_reviewers r JOIN members m ON m.id = r.member_id AND m.active = 1 ORDER BY r.program, r.sort, m.name").all<{ program: string }>()).results;
  const manage = level === "manage";
  const range = fiscalRange(year);
  return json({
    level,
    year,
    years,
    programs,
    rota,
    awards,
    members: atLeast(level, "record") ? (await env.DB.prepare("SELECT id, name, department FROM members WHERE active = 1 ORDER BY name").all()).results : [],
    budgets: manage ? (await env.DB.prepare("SELECT b.id, b.name, b.allocated_cents FROM fin_budgets b JOIN fin_years y ON y.id = b.year_id WHERE y.starts_on = ?1 ORDER BY b.sort, b.name").bind(range.starts_on).all()).results : [],
  });
});

/** POST { program, infoready?, received_on?, review_due?, reviewer_id?, requested?, college?, level?, … }: logs an application from InfoReady. With no reviewer given, the rota picks one. */
export const onRequestPost = portal(async ({ env, data, request }) => {
  const { level } = await awardsAccess(env.DB, data.member);
  need(level, "record");
  const body = await readJson(request);
  if (!isProgram(body.program)) throw new HttpError(400, "Choose the travel subsidy or the health deductible subsidy.");
  const f = detailFields(body, false);
  const received = (f.received_on as string | undefined) ?? easternToday();
  f.received_on = received;
  if (!f.review_due) {
    const d = new Date(`${received}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 7);
    f.review_due = d.toISOString().slice(0, 10);
  }
  if (f.infoready && (await env.DB.prepare("SELECT 1 FROM awards WHERE program = ?1 AND infoready = ?2").bind(body.program, f.infoready).first())) throw new HttpError(409, `InfoReady ${f.infoready} is already logged.`);
  let reviewer = int(body, "reviewer_id", { min: 1, max: 1e9 });
  if (reviewer && !(await env.DB.prepare("SELECT 1 FROM members WHERE id = ?1 AND active = 1").bind(reviewer).first())) throw new HttpError(400, "That reviewer isn't on the board.");
  if (!reviewer && body.reviewer_id !== 0) {
    const rota = (await env.DB.prepare("SELECT r.member_id FROM award_reviewers r JOIN members m ON m.id = r.member_id AND m.active = 1 WHERE r.program = ?1 ORDER BY r.sort").bind(body.program).all<{ member_id: number }>()).results.map((r) => r.member_id);
    const open = (await env.DB.prepare("SELECT reviewer_id, status FROM awards WHERE status = 'review' AND reviewer_id IS NOT NULL").all<{ reviewer_id: number; status: "review" }>()).results;
    const last = Object.fromEntries((await env.DB.prepare("SELECT reviewer_id, MAX(assigned_at) AS at FROM awards WHERE reviewer_id IS NOT NULL GROUP BY reviewer_id").all<{ reviewer_id: number; at: string }>()).results.map((r) => [r.reviewer_id, r.at]));
    reviewer = nextReviewer(rota, open, last);
  }
  const cols = Object.keys(f);
  const row = await env.DB.prepare(
    `INSERT INTO awards (program, year_label, reviewer_id, assigned_at, created_by, ${cols.join(", ")}) VALUES (?1, ?2, ?3, ?4, ?5, ${cols.map((_, i) => `?${i + 6}`).join(", ")}) RETURNING *`,
  )
    .bind(body.program, fiscalLabel(received), reviewer ?? null, reviewer ? new Date().toISOString() : null, data.member.email, ...Object.values(f))
    .first<{ id: number }>();
  await audit(env.DB, data.member.email, "log", "award", row!.id, { program: body.program, reviewer }).run();
  return json({ award: row }, 201);
});
