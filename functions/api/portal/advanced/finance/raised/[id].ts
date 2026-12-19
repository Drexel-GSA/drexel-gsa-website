import { audit } from "../../../../../../server/advanced/guard.ts";
import { financeLevel } from "../../../../../../server/advanced/finance.ts";
import { idParam, json, portal } from "../../../../../../server/advanced/http.ts";

export const onRequestDelete = portal(async (ctx) => {
  await financeLevel(ctx.env.DB, ctx.data.member, "manage");
  const id = idParam(ctx);
  await ctx.env.DB.batch([ctx.env.DB.prepare("DELETE FROM fin_raised WHERE id = ?1").bind(id), audit(ctx.env.DB, ctx.data.member.email, "delete", "fin_raised", id)]);
  return json({ ok: true });
});
