import { pageScope, requireMemberScope } from "../../../../../server/action-guard.ts";
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/http.ts";
import { questBySlug } from "../../../../../server/quests.ts";
import type { PortalContext } from "../../../../../server/types.ts";
import { int } from "../../../../../server/validate.ts";

/** Whose completion to record: yourself, or anyone when an admin passes member_id. */
async function target(ctx: PortalContext) {
  const slug = String(ctx.params.slug ?? "");
  const mod = await ctx.env.DB.prepare("SELECT id FROM training_modules WHERE slug = ?1 AND active = 1").bind(slug).first<{ id: number }>();
  if (!mod) throw new HttpError(404, "No such training module.");
  let memberId = ctx.data.member.id;
  if ((ctx.request.headers.get("content-type") ?? "").includes("application/json")) {
    const other = int(await readJson(ctx.request), "member_id", { min: 1, max: 1e9 });
    if (other && other !== memberId) {
      requireAdmin(ctx.data.member);
      memberId = other;
    }
  }
  const scope=pageScope(ctx.data,"training","edit");
  await requireMemberScope(ctx.env.DB,ctx.data,scope,memberId);
  return { moduleId: mod.id, memberId, slug };
}

/** POST /api/portal/training/:slug/complete : mark a module done. */
export const onRequestPost = portal(async (ctx) => {
  const { moduleId, memberId, slug } = await target(ctx);
  const { env, data } = ctx;
  // Quests count only when every checkpoint is passed. Admins can still record training done elsewhere.
  if (questBySlug(slug) && data.member.role !== "admin") throw new HttpError(400, "Finish this training's quest to complete it.");
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO training_completions (member_id, module_id, recorded_by) VALUES (?1, ?2, ?3)").bind(
      memberId,
      moduleId,
      data.member.email,
    ),
    audit(env.DB, data.member.email, "complete", "training", memberId, { slug }),
  ]);
  return json({ ok: true });
});

/** DELETE /api/portal/training/:slug/complete : undo a completion. */
export const onRequestDelete = portal(async (ctx) => {
  const { moduleId, memberId, slug } = await target(ctx);
  const { env, data } = ctx;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM training_completions WHERE member_id = ?1 AND module_id = ?2").bind(memberId, moduleId),
    audit(env.DB, data.member.email, "uncomplete", "training", memberId, { slug }),
  ]);
  return json({ ok: true });
});

