import { audit } from "../../../../../../server/advanced/guard.ts";
import { budgetFor, financeLevel } from "../../../../../../server/advanced/finance.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { lineFields } from "../../../../../../server/advanced/finance-forms.ts";

async function lineOf(ctx: Parameters<Parameters<typeof portal>[0]>[0]) {
  const level = await financeLevel(ctx.env.DB, ctx.data.member, "record");
  const line = await ctx.env.DB.prepare("SELECT * FROM fin_lines WHERE id = ?1").bind(idParam(ctx)).first<{ id: number; budget_id: number }>();
  if (!line) throw new HttpError(404, "That budget line doesn't exist.");
  await budgetFor(ctx.env.DB, line.budget_id, ctx.data.member, level, "record");
  return { level, line };
}

export const onRequestPatch = portal(async (ctx) => {
  const { level, line } = await lineOf(ctx);
  const f = await lineFields(ctx.env.DB, await readJson(ctx.request), level === "manage", true);
  if (!Object.keys(f).length) throw new HttpError(400, "Nothing to change.");
  const cols = Object.keys(f);
  const row = await ctx.env.DB.prepare(`UPDATE fin_lines SET ${cols.map((c, i) => `${c} = ?${i + 2}`).join(", ")} WHERE id = ?1 RETURNING *`).bind(line.id, ...Object.values(f)).first();
  await audit(ctx.env.DB, ctx.data.member.email, "update", "fin_line", line.id, { fields: cols }).run();
  return json({ line: row });
});

export const onRequestDelete = portal(async (ctx) => {
  const { line } = await lineOf(ctx);
  await ctx.env.DB.batch([ctx.env.DB.prepare("UPDATE fin_spend SET line_id = NULL WHERE line_id = ?1").bind(line.id), ctx.env.DB.prepare("DELETE FROM fin_lines WHERE id = ?1").bind(line.id), audit(ctx.env.DB, ctx.data.member.email, "delete", "fin_line", line.id)]);
  return json({ ok: true });
});
