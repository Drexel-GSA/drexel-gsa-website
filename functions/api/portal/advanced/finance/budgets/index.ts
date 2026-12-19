import { audit } from "../../../../../../server/advanced/guard.ts";
import { financeLevel, moneyField } from "../../../../../../server/advanced/finance.ts";
import { HttpError, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { int, oneOf, str } from "../../../../../../server/advanced/validate.ts";

/** POST (Finance) { year_id, name, department?, kind, allocated }: a budget for a department or a set-aside fund. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  await financeLevel(env.DB, data.member, "manage");
  const body = await readJson(request);
  const yearId = int(body, "year_id", { min: 1, max: 1e9, required: true })!;
  if (!(await env.DB.prepare("SELECT id FROM fin_years WHERE id = ?1").bind(yearId).first())) throw new HttpError(404, "No such year.");
  const name = str(body, "name", { max: 80, required: true })!;
  if (await env.DB.prepare("SELECT id FROM fin_budgets WHERE year_id = ?1 AND name = ?2").bind(yearId, name).first()) throw new HttpError(409, `There's already a budget called ${name} this year.`);
  const row = await env.DB.prepare("INSERT INTO fin_budgets (year_id, name, department, kind, allocated_cents, sort, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) RETURNING *")
    .bind(yearId, name, str(body, "department", { max: 100 }), oneOf(body, "kind", ["department", "fund", "suborgs"] as const) ?? "department", moneyField(body, "allocated") ?? 0, int(body, "sort", { min: 0, max: 999 }) ?? 0, str(body, "notes", { max: 1000 }))
    .first<{ id: number }>();
  await audit(env.DB, data.member.email, "create", "fin_budget", row!.id, { name }).run();
  return json({ budget: row }, 201);
});
