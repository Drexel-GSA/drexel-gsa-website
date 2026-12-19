import { audit } from "../../../../../../server/advanced/guard.ts";
import { financeLevel } from "../../../../../../server/advanced/finance.ts";
import { orgYearFields } from "../../../../../../server/advanced/finance-orgs.ts";
import { HttpError, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { int, str } from "../../../../../../server/advanced/validate.ts";

/** POST (Finance) { year_id, name, short?, fund?, tier?, requested?, … }: adds an organization (or an existing one) to a year. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  await financeLevel(env.DB, data.member, "manage");
  const body = await readJson(request);
  const yearId = int(body, "year_id", { min: 1, max: 1e9, required: true })!;
  if (!(await env.DB.prepare("SELECT id FROM fin_years WHERE id = ?1").bind(yearId).first())) throw new HttpError(404, "No such year.");
  const name = str(body, "name", { max: 150, required: true })!;
  const org =
    (await env.DB.prepare("SELECT id FROM fin_orgs WHERE name = ?1").bind(name).first<{ id: number }>()) ??
    (await env.DB.prepare("INSERT INTO fin_orgs (name, short, fund) VALUES (?1, ?2, ?3) RETURNING id").bind(name, str(body, "short", { max: 30 }), str(body, "fund", { max: 30 })).first<{ id: number }>());
  if (await env.DB.prepare("SELECT 1 FROM fin_org_years WHERE year_id = ?1 AND org_id = ?2").bind(yearId, org!.id).first()) throw new HttpError(409, `${name} is already in this year.`);
  const f = orgYearFields(body);
  const cols = Object.keys(f);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO fin_org_years (year_id, org_id, updated_by, updated_at${cols.map((c) => `, ${c}`).join("")}) VALUES (?1, ?2, ?3, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')${cols.map((_, i) => `, ?${i + 4}`).join("")})`).bind(yearId, org!.id, data.member.email, ...Object.values(f)),
    audit(env.DB, data.member.email, "create", "fin_org", org!.id, { year: yearId }),
  ]);
  return json({ org_id: org!.id }, 201);
});
