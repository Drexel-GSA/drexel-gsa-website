import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { breakTie, closeMotion, motionById, present, settle, tallyOf } from "../../../../../../server/advanced/votes.ts";

/** GET /api/portal/motions/:id : one motion, with who has voted (and, for recorded votes once closed, how). */
export const onRequestGet = portal(async (ctx) => {
  await settle(ctx.env.DB);
  const m = await motionById(ctx.env.DB, idParam(ctx));
  return json({ motion: await present(ctx.env.DB, m, ctx.data.member, true) });
});

/** POST (admin) { action: "close" | "withdraw" | "tiebreak", decision? }: close early, withdraw, or record the Advisory Board's tie-break. */
export const onRequestPost = portal(async (ctx) => {
  const { env, request, data } = ctx;
  requireAdmin(data.member);
  const m = await motionById(env.DB, idParam(ctx));
  const body = await readJson(request);
  if (body.action === "close") {
    if (m.status !== "open") throw new HttpError(409, "This motion is already closed.");
    await closeMotion(env.DB, m, await tallyOf(env.DB, m), data.member.email);
  } else if (body.action === "withdraw") {
    if (m.status !== "open") throw new HttpError(409, "Only an open motion can be withdrawn.");
    await env.DB.batch([
      env.DB.prepare("UPDATE motions SET status = 'withdrawn', closed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1").bind(m.id),
      ...(m.application_id ? [env.DB.prepare("UPDATE applications SET status = 'interviewed', motion_id = NULL WHERE id = ?1 AND status = 'nominated'").bind(m.application_id)] : []),
      audit(env.DB, data.member.email, "withdraw", "motion", m.id),
    ]);
  } else if (body.action === "tiebreak") {
    if (body.decision !== "passed" && body.decision !== "failed") throw new HttpError(400, "Record whether the Advisory Board passed or failed it.");
    await breakTie(env.DB, m, body.decision, data.member.email);
  } else throw new HttpError(400, "Unknown action.");
  return json({ motion: await present(env.DB, await motionById(env.DB, m.id), data.member, true) });
});
