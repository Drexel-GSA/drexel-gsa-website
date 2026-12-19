import { audit } from "../../../../../../server/advanced/guard.ts";
import { financeLevel } from "../../../../../../server/advanced/finance.ts";
import { orgYearFields } from "../../../../../../server/advanced/finance-orgs.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { int, str } from "../../../../../../server/advanced/validate.ts";

/** PATCH (Finance) { year_id, name?, short?, fund?, active?, tier?, requested?, cut_pct?, other_cut?, cut_reason?, final?, raised?, spent?, reviewer?, notes? } */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  await financeLevel(env.DB, data.member, "manage");
  const id = idParam(ctx);
  const body = await readJson(request);
  const yearId = int(body, "year_id", { min: 1, max: 1e9, required: true })!;
  const steps = [];
  const org: Record<string, unknown> = {};
  if ("name" in body) org.name = str(body, "name", { max: 150, required: true });
  if ("short" in body) org.short = str(body, "short", { max: 30 });
  if ("fund" in body) org.fund = str(body, "fund", { max: 30 });
  if ("active" in body) org.active = body.active === false ? 0 : 1;
  if (Object.keys(org).length) steps.push(env.DB.prepare(`UPDATE fin_orgs SET ${Object.keys(org).map((c, i) => `${c} = ?${i + 2}`).join(", ")} WHERE id = ?1`).bind(id, ...Object.values(org)));
  const f = orgYearFields(body);
  if (Object.keys(f).length) steps.push(env.DB.prepare(`UPDATE fin_org_years SET ${Object.keys(f).map((c, i) => `${c} = ?${i + 4}`).join(", ")}, updated_by = ?3, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE year_id = ?1 AND org_id = ?2`).bind(yearId, id, data.member.email, ...Object.values(f)));
  if (!steps.length) throw new HttpError(400, "Nothing to change.");
  if (!(await env.DB.prepare("SELECT 1 FROM fin_org_years WHERE year_id = ?1 AND org_id = ?2").bind(yearId, id).first())) throw new HttpError(404, "That organization isn't in this year.");
  await env.DB.batch([...steps, audit(env.DB, data.member.email, "update", "fin_org", id, { year: yearId, fields: Object.keys(body) })]);
  return json({ ok: true });
});

/** DELETE (Finance) ?year=ID: takes the organization out of that year. */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data, request } = ctx;
  await financeLevel(env.DB, data.member, "manage");
  const id = idParam(ctx);
  const year = Number(new URL(request.url).searchParams.get("year"));
  await env.DB.batch([env.DB.prepare("DELETE FROM fin_org_years WHERE year_id = ?1 AND org_id = ?2").bind(year, id), audit(env.DB, data.member.email, "remove", "fin_org", id, { year })]);
  return json({ ok: true });
});
