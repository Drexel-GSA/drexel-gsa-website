import { audit } from "../../../../../../server/advanced/guard.ts";
import { financeLevel, moneyField } from "../../../../../../server/advanced/finance.ts";
import { HttpError, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { date, int, str } from "../../../../../../server/advanced/validate.ts";

/** POST (Finance) { year_id, source, amount, received_on?, notes? }: money GSA raised. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  await financeLevel(env.DB, data.member, "manage");
  const body = await readJson(request);
  const yearId = int(body, "year_id", { min: 1, max: 1e9, required: true })!;
  if (!(await env.DB.prepare("SELECT id FROM fin_years WHERE id = ?1").bind(yearId).first())) throw new HttpError(404, "No such year.");
  const row = await env.DB.prepare("INSERT INTO fin_raised (year_id, source, amount_cents, received_on, notes, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING *")
    .bind(yearId, str(body, "source", { max: 150, required: true }), moneyField(body, "amount", { required: true }), date(body, "received_on"), str(body, "notes", { max: 1000 }), data.member.email)
    .first<{ id: number }>();
  await audit(env.DB, data.member.email, "create", "fin_raised", row!.id).run();
  return json({ raised: row }, 201);
});
