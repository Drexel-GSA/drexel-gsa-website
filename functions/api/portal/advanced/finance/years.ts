import { audit } from "../../../../../server/advanced/guard.ts";
import { financeLevel, yearLabel, type BudgetRow } from "../../../../../server/advanced/finance.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { int } from "../../../../../server/advanced/validate.ts";

/** POST (Finance) { label: "FY28", copy_from?: yearId }: a new fiscal year, optionally with last year's budgets and organizations carried over (amounts kept as a starting point). */
export const onRequestPost = portal(async ({ env, request, data }) => {
  await financeLevel(env.DB, data.member, "manage");
  const body = await readJson(request);
  const y = yearLabel(body);
  if (await env.DB.prepare("SELECT id FROM fin_years WHERE label = ?1").bind(y.label).first()) throw new HttpError(409, `${y.label} already exists.`);
  const created = await env.DB.prepare("INSERT INTO fin_years (label, starts_on, ends_on, created_by) VALUES (?1, ?2, ?3, ?4) RETURNING *").bind(y.label, y.starts_on, y.ends_on, data.member.email).first<{ id: number }>();
  const from = int(body, "copy_from", { min: 1, max: 1e9 });
  if (from) {
    const { results } = await env.DB.prepare("SELECT * FROM fin_budgets WHERE year_id = ?1").bind(from).all<BudgetRow>();
    await env.DB.batch([
      ...results.map((b) => env.DB.prepare("INSERT INTO fin_budgets (year_id, name, department, kind, allocated_cents, sort, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)").bind(created!.id, b.name, b.department, b.kind, b.allocated_cents, b.sort, b.notes)),
      env.DB.prepare("INSERT INTO fin_org_years (year_id, org_id, tier) SELECT ?1, org_id, tier FROM fin_org_years WHERE year_id = ?2").bind(created!.id, from),
    ]);
  }
  await audit(env.DB, data.member.email, "create", "fin_year", created!.id, { label: y.label, copy_from: from }).run();
  return json({ year: created }, 201);
});

/** PATCH (Finance) { id, awards_public: boolean }: show or hide this year's sponsored-organization awards on the public website. */
export const onRequestPatch = portal(async ({ env, request, data }) => {
  await financeLevel(env.DB, data.member, "manage");
  const body = await readJson(request);
  const id = int(body, "id", { min: 1, max: 1e9 });
  if (!id || typeof body.awards_public !== "boolean") throw new HttpError(400, "Give the year id and awards_public as true or false.");
  const r = await env.DB.prepare("UPDATE fin_years SET awards_public = ?1 WHERE id = ?2").bind(body.awards_public ? 1 : 0, id).run();
  if (!r.meta.changes) throw new HttpError(404, "That fiscal year doesn't exist.");
  await audit(env.DB, data.member.email, body.awards_public ? "publish" : "unpublish", "fin_awards", id).run();
  return json({ ok: true });
});
