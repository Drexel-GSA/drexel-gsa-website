import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { moduleBySlug, parse } from "../../../../../../server/advanced/training.ts";
import { grade, quizzes } from "../../../../../../web/components/portal-advanced/training-rules.ts";

/**
 * POST /api/portal/training/:slug/submit { answers: { [question id]: number[] } }
 * Marks the quiz on the server, so answers never reach the browser before you try. Passing finishes the training.
 */
export const onRequestPost = portal(async ({ env, data, params, request }) => {
  const m = await moduleBySlug(env.DB, String(params.slug ?? ""));
  if (!m.active || !m.published_at) throw new HttpError(404, "No such training.");
  const blocks = parse(m.blocks);
  if (!quizzes(blocks).length) throw new HttpError(400, "This training has no quiz. Mark it done instead.");
  const body = await readJson(request);
  const answers = body.answers && typeof body.answers === "object" ? (body.answers as Record<string, unknown>) : {};
  const result = grade(blocks, answers, m.pass_score);
  const writes = [
    env.DB.prepare("INSERT INTO training_attempts (member_id, module_id, version, score, passed) VALUES (?1, ?2, ?3, ?4, ?5)").bind(data.member.id, m.id, m.version, result.score, result.passed ? 1 : 0),
  ];
  if (result.passed) {
    writes.push(
      env.DB.prepare(
        "INSERT INTO advanced_training_completions (member_id, module_id, recorded_by, version) VALUES (?1, ?2, ?3, ?4) " +
          "ON CONFLICT (member_id, module_id) DO UPDATE SET version = excluded.version, completed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), recorded_by = excluded.recorded_by",
      ).bind(data.member.id, m.id, data.member.email, m.version),
      audit(env.DB, data.member.email, "pass", "training", data.member.id, { slug: m.slug, score: result.score }),
      env.DB.prepare("DELETE FROM training_progress WHERE member_id = ?1 AND module_id = ?2").bind(data.member.id, m.id),
    );
  }
  await env.DB.batch(writes);
  return json({ ...result, pass_score: m.pass_score });
});
