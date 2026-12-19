import { pageScope, scopeMatches, requireScope } from "../../../../server/action-guard.ts";
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { cents, int, period, str } from "../../../../server/validate.ts";

/** GET /api/portal/reports?period=YYYY-MM : that month's department reports. */
export const onRequestGet = portal(async ({ env, request, data }) => {
  const p = period(new URL(request.url).searchParams.get("period"));
  const { results } = await env.DB.prepare("SELECT * FROM reports WHERE period = ?1 ORDER BY department").bind(p).all<{department:string;submitted_by:string}>();
  return json({ period: p, reports: results.filter(row=>scopeMatches(data,pageScope(data,"reports"),{department:row.department,email:row.submitted_by})) });
});

/**
 * POST /api/portal/reports : submit or update a department's monthly report.
 * Officers report for their own department; admins may report for any department.
 */
export const onRequestPost = portal(async ({ env, request, data }) => {
  const body = await readJson(request);
  const p = period(body.period);
  const department = str(body, "department", { max: 100 }) ?? data.member.department;
  if (!department) throw new HttpError(400, "Your roster entry has no department. Ask an admin to set it, or choose a department.");
  const scope = pageScope(data,"reports","edit");
  if (scope === "own") throw new HttpError(403,"Monthly reports are department records; department scope is required to submit.");
  requireScope(data,scope,{department});
  if (data.member.role !== "admin" && department !== data.member.department) {
    throw new HttpError(403, `You can report for ${data.member.department ?? "your own department"} only.`);
  }
  const values = {
    summary: str(body, "summary", { max: 3000, min: 10, required: true }),
    wins: str(body, "wins", { max: 2000 }),
    blockers: str(body, "blockers", { max: 2000 }),
    events_held: int(body, "events_held", { min: 0, max: 500 }),
    attendance: int(body, "attendance", { min: 0, max: 100_000 }),
    spend_cents: cents(body, "spend", 500_000),
  };
  const [saved] = await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO reports (department, period, summary, wins, blockers, events_held, attendance, spend_cents, submitted_by) " +
        "VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) " +
        "ON CONFLICT (department, period) DO UPDATE SET summary = excluded.summary, wins = excluded.wins, " +
        "blockers = excluded.blockers, events_held = excluded.events_held, attendance = excluded.attendance, " +
        "spend_cents = excluded.spend_cents, submitted_by = excluded.submitted_by, " +
        "updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') RETURNING *",
    ).bind(
      department,
      p,
      values.summary,
      values.wins,
      values.blockers,
      values.events_held,
      values.attendance,
      values.spend_cents,
      data.member.email,
    ),
    audit(env.DB, data.member.email, "submit", "report", null, { department, period: p }),
  ]);
  return json({ report: saved.results[0] });
});

