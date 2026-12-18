/**
 * GET  /api/portal/training/:slug/quest : the quest's lessons and questions (no answers) and my progress.
 * POST /api/portal/training/:slug/quest : { level, choice } checks one answer; the last level completes the module.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { checkAnswer, publicQuest, questBySlug } from "../../../../../server/quests.ts";

const load = (slug: unknown) => {
  const q = typeof slug === "string" ? questBySlug(slug) : null;
  if (!q) throw new HttpError(404, "This training has no quest.");
  return q;
};

export const onRequestGet = portal(async ({ env, params, data }) => {
  const q = load(params.slug);
  const row = await env.DB.prepare("SELECT passed FROM quest_progress WHERE member_id = ?1 AND slug = ?2").bind(data.member.id, q.slug).first<{ passed: number }>();
  return json({ quest: publicQuest(q), passed: row?.passed ?? 0 });
});

export const onRequestPost = portal(async ({ env, params, request, data }) => {
  const q = load(params.slug);
  const body = await readJson(request, 1_000);
  const row = await env.DB.prepare("SELECT passed FROM quest_progress WHERE member_id = ?1 AND slug = ?2").bind(data.member.id, q.slug).first<{ passed: number }>();
  const passed = row?.passed ?? 0;
  const r = checkAnswer(q, passed, Number(body.level), Number(body.choice));
  if (!r.ok) throw new HttpError(400, r.error);
  if (!r.correct) return json({ correct: false, passed });
  const next = Math.max(passed, Number(body.level) + 1);
  const stmts = [
    env.DB.prepare(
      "INSERT INTO quest_progress (member_id, slug, passed) VALUES (?1, ?2, ?3) ON CONFLICT(member_id, slug) DO UPDATE SET passed = MAX(passed, ?3), updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')",
    ).bind(data.member.id, q.slug, next),
  ];
  if (r.finished) {
    stmts.push(
      env.DB.prepare(
        "INSERT OR IGNORE INTO training_completions (member_id, module_id, recorded_by) SELECT ?1, id, ?2 FROM training_modules WHERE slug = ?3",
      ).bind(data.member.id, data.member.email, q.slug),
      audit(env.DB, data.member.email, "finish_quest", "training", data.member.id, { slug: q.slug }),
    );
  }
  await env.DB.batch(stmts);
  return json({ correct: true, why: r.why, passed: next, finished: r.finished });
});
