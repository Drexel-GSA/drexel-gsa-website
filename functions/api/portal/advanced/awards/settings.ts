import { audit } from "../../../../../server/advanced/guard.ts";
import { awardsAccess, need } from "../../../../../server/advanced/awards.ts";
import { moneyField } from "../../../../../server/advanced/finance.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { int } from "../../../../../server/advanced/validate.ts";
import { isProgram } from "../../../../../web/components/portal-advanced/award-rules.ts";
import { fiscalRange } from "../../../../../web/components/portal-advanced/finance-rules.ts";

/** PUT (manage) { program, year, allocation, cap, budget_id? }: a program's money for one fiscal year. */
export const onRequestPut = portal(async ({ env, data, request }) => {
  need((await awardsAccess(env.DB, data.member)).level, "manage");
  const body = await readJson(request);
  if (!isProgram(body.program)) throw new HttpError(400, "Unknown program.");
  const year = String(body.year ?? "");
  if (!/^FY\d{2}$/.test(year)) throw new HttpError(400, "The year looks like FY27.");
  const budget = int(body, "budget_id", { min: 1, max: 1e9 });
  if (budget && !(await env.DB.prepare("SELECT 1 FROM fin_budgets b JOIN fin_years y ON y.id = b.year_id WHERE b.id = ?1 AND y.starts_on = ?2").bind(budget, fiscalRange(year).starts_on).first())) throw new HttpError(400, `That budget isn't in ${year}.`);
  const allocation = moneyField(body, "allocation", { required: true })!;
  const cap = moneyField(body, "cap", { required: true, max: 100_000 })!;
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO award_years (program, year_label, allocation_cents, cap_cents, budget_id, updated_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (program, year_label) DO UPDATE SET allocation_cents = excluded.allocation_cents, cap_cents = excluded.cap_cents, budget_id = excluded.budget_id, updated_by = excluded.updated_by, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')",
    ).bind(body.program, year, allocation, cap, budget, data.member.email),
    audit(env.DB, data.member.email, "settings", "award_year", null, { program: body.program, year, allocation, cap, budget }),
  ]);
  return json({ ok: true });
});
