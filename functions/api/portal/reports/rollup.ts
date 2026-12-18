import { json, portal } from "../../../../server/http.ts";
import { buildRollup, type Report } from "../../../../server/reports.ts";
import { period } from "../../../../server/validate.ts";

/** GET /api/portal/reports/rollup?period=YYYY-MM : totals, missing departments and a digest to paste into Teams. */
export const onRequestGet = portal(async ({ env, request }) => {
  const p = period(new URL(request.url).searchParams.get("period"));
  const [reports, depts] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM reports WHERE period = ?1").bind(p),
    env.DB.prepare("SELECT DISTINCT department FROM members WHERE active = 1 AND department IS NOT NULL AND department <> ''"),
  ]);
  const departments = (depts.results as { department: string }[]).map((d) => d.department);
  return json(buildRollup(p, reports.results as Report[], departments));
});

