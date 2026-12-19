import { audit } from "../../../../../../server/advanced/guard.ts";
import { financeLevel, moneyField } from "../../../../../../server/advanced/finance.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { int, oneOf, str } from "../../../../../../server/advanced/validate.ts";

/** PATCH (Finance) { name?, department?, kind?, allocated?, sort?, notes? } */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  await financeLevel(env.DB, data.member, "manage");
  const id = idParam(ctx);
  const body = await readJson(request);
  const sets: string[] = [];
  const binds: unknown[] = [id];
  const set = (col: string, v: unknown) => (binds.push(v), sets.push(`${col} = ?${binds.length}`));
  if ("name" in body) set("name", str(body, "name", { max: 80, required: true }));
  if ("department" in body) set("department", str(body, "department", { max: 100 }));
  if ("kind" in body) set("kind", oneOf(body, "kind", ["department", "fund", "suborgs"] as const, true));
  if ("allocated" in body) set("allocated_cents", moneyField(body, "allocated", { required: true }));
  if ("sort" in body) set("sort", int(body, "sort", { min: 0, max: 999 }) ?? 0);
  if ("notes" in body) set("notes", str(body, "notes", { max: 1000 }));
  if (!sets.length) throw new HttpError(400, "Nothing to change.");
  const row = await env.DB.prepare(`UPDATE fin_budgets SET ${sets.join(", ")} WHERE id = ?1 RETURNING *`).bind(...binds).first();
  if (!row) throw new HttpError(404, "That budget doesn't exist.");
  await audit(env.DB, data.member.email, "update", "fin_budget", id, { fields: Object.keys(body) }).run();
  return json({ budget: row });
});

/** DELETE (Finance): only a budget with no spending recorded against it. */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  await financeLevel(env.DB, data.member, "manage");
  const id = idParam(ctx);
  if (await env.DB.prepare("SELECT id FROM fin_spend WHERE budget_id = ?1 LIMIT 1").bind(id).first()) throw new HttpError(409, "This budget has spending recorded against it. Move or delete that first.");
  await env.DB.batch([env.DB.prepare("DELETE FROM fin_lines WHERE budget_id = ?1").bind(id), env.DB.prepare("DELETE FROM fin_budgets WHERE id = ?1").bind(id), audit(env.DB, data.member.email, "delete", "fin_budget", id)]);
  return json({ ok: true });
});
