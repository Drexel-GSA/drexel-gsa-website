import { HttpError, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { moduleBySlug, parse } from "../../../../../../server/advanced/training.ts";
import { grade, quizzes } from "../../../../../../web/components/portal-advanced/training-rules.ts";

/**
 * POST /api/portal/training/:slug/check { id, answer: number[] } : marks one question as soon as it is answered,
 * so the learner hears straight away. Nothing is recorded; finishing the training uses /submit.
 */
export const onRequestPost = portal(async ({ env, params, request }) => {
  const m = await moduleBySlug(env.DB, String(params.slug ?? ""));
  if (!m.active || !m.published_at) throw new HttpError(404, "No such training.");
  const body = await readJson(request);
  const q = quizzes(parse(m.blocks)).find((x) => x.id === body.id);
  if (!q) throw new HttpError(404, "No such question.");
  return json(grade([q], { [q.id]: body.answer }, 100).results[0]);
});
