import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../../server/advanced/http.ts";
import type { PortalContext } from "../../../../../../server/advanced/types.ts";
import { parse } from "../../../../../../server/advanced/training.ts";
import { int } from "../../../../../../server/advanced/validate.ts";
import { quizzes } from "../../../../../../web/components/portal-advanced/training-rules.ts";

/** Whose completion to record: yourself, or anyone when an admin passes member_id. */
async function target(ctx: PortalContext) {
  const slug = String(ctx.params.slug ?? "");
  const mod = await ctx.env.DB.prepare("SELECT id, version, blocks FROM advanced_training_modules WHERE slug = ?1 AND active = 1 AND published_at IS NOT NULL").bind(slug).first<{ id: number; version: number; blocks: string | null }>();
  if (!mod) throw new HttpError(404, "No such training module.");
  let memberId = ctx.data.member.id;
  if ((ctx.request.headers.get("content-type") ?? "").includes("application/json")) {
    const other = int(await readJson(ctx.request), "member_id", { min: 1, max: 1e9 });
    if (other && other !== memberId) {
      requireAdmin(ctx.data.member);
      memberId = other;
    }
  }
  return { moduleId: mod.id, memberId, slug, version: mod.version, quiz: quizzes(parse(mod.blocks)).length > 0 };
}

/** POST /api/portal/training/:slug/complete : mark a module done. */
export const onRequestPost = portal(async (ctx) => {
  const { moduleId, memberId, slug, version, quiz } = await target(ctx);
  const { env, data } = ctx;
  // Admins can still record training done some other way (in person, at the retreat).
  if (quiz && data.member.role !== "admin") throw new HttpError(409, "Pass the quiz to finish this training.");
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO advanced_training_completions (member_id, module_id, recorded_by, version) VALUES (?1, ?2, ?3, ?4) " +
        "ON CONFLICT (member_id, module_id) DO UPDATE SET version = excluded.version, completed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), recorded_by = excluded.recorded_by",
    ).bind(memberId, moduleId, data.member.email, version),
    audit(env.DB, data.member.email, "complete", "training", memberId, { slug }),
    env.DB.prepare("DELETE FROM training_progress WHERE member_id = ?1 AND module_id = ?2").bind(memberId, moduleId),
  ]);
  return json({ ok: true });
});

/** DELETE /api/portal/training/:slug/complete : undo a completion. */
export const onRequestDelete = portal(async (ctx) => {
  const { moduleId, memberId, slug } = await target(ctx);
  const { env, data } = ctx;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM advanced_training_completions WHERE member_id = ?1 AND module_id = ?2").bind(memberId, moduleId),
    audit(env.DB, data.member.email, "uncomplete", "training", memberId, { slug }),
  ]);
  return json({ ok: true });
});
