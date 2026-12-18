/** PUT /api/portal/finance/budget : { fiscal_year, department, allocated } (Finance and admins). */
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { isFinance } from "../../../../server/finance.ts";
import { cents, str } from "../../../../server/validate.ts";

export const onRequestPut = portal(async ({ env, request, data }) => {
  if (!isFinance(data.member)) throw new HttpError(403, "Only Finance and admins set budgets.");
  const body = await readJson(request, 1_000);
  const fy = str(body, "fiscal_year", { max: 7, required: true })!;
  if (!/^\d{4}-\d{2}$/.test(fy)) throw new HttpError(400, "Fiscal year looks like 2026-27.");
  const department = str(body, "department", { max: 80, required: true })!;
  const allocated = cents(body, "allocated", 500_000) ?? 0;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO budgets (fiscal_year, department, allocated_cents, updated_by) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (fiscal_year, department) DO UPDATE SET allocated_cents = ?3, updated_by = ?4, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')")
      .bind(fy, department, allocated, data.member.email),
    audit(env.DB, data.member.email, "set_budget", "budget", null, { fy, department, allocated }),
  ]);
  return json({ ok: true });
});
