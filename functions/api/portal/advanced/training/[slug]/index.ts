import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { moduleBySlug, parse, readSettings, visible, VALID_COMPLETIONS } from "../../../../../../server/advanced/training.ts";
import { bool, date, int, str } from "../../../../../../server/advanced/validate.ts";
import { forLearner, personalDue, readBlocks } from "../../../../../../web/components/portal-advanced/training-rules.ts";

const slugOf = (p: Record<string, string | string[]>) => String(p.slug ?? "");

/**
 * GET /api/portal/training/:slug : the lesson as a learner sees it (no quiz answers), with your progress.
 * Admins with ?edit=1 get the draft and the published lesson in full, answers included.
 */
export const onRequestGet = portal(async ({ env, data, params, request }) => {
  const admin = data.member.role === "admin";
  const m = await moduleBySlug(env.DB, slugOf(params));
  if (!visible(m, admin)) throw new HttpError(404, "No such training.");
  const edit = admin && new URL(request.url).searchParams.get("edit") === "1";
  const [done, tries, files, saved] = await Promise.all([
    env.DB.prepare(`${VALID_COMPLETIONS} AND c.member_id = ?1 AND c.module_id = ?2`).bind(data.member.id, m.id).first<{ completed_at: string }>(),
    env.DB.prepare("SELECT score, passed, at FROM training_attempts WHERE member_id = ?1 AND module_id = ?2 ORDER BY id DESC LIMIT 5").bind(data.member.id, m.id).all(),
    env.DB.prepare("SELECT id, name, type, size FROM training_files WHERE module_id = ?1").bind(m.id).all(),
    env.DB.prepare("SELECT state FROM training_progress WHERE member_id = ?1 AND module_id = ?2 AND version = ?3").bind(data.member.id, m.id, m.version).first<{ state: string }>(),
  ]);
  let progress: unknown = null;
  try {
    progress = saved ? JSON.parse(saved.state) : null;
  } catch {
    // A damaged save just means starting from the top.
  }
  const base = {
    id: m.id,
    slug: m.slug,
    title: m.title,
    description: m.description,
    url: m.url,
    required: m.required,
    departments: m.departments,
    due_on: m.due_on,
    due_days: m.due_days,
    my_due: personalDue(m.due_on, m.due_days, data.member.created_at),
    category: m.category,
    minutes: m.minutes,
    pass_score: m.pass_score,
    sort: m.sort,
    version: m.version,
    cover: m.cover,
    published: m.published_at !== null,
  };
  return json({
    module: base,
    blocks: edit ? parse(m.blocks) : forLearner(parse(m.blocks)),
    draft: edit ? parse(m.draft ?? m.blocks) : null,
    files: files.results,
    completed_at: done?.completed_at ?? null,
    attempts: tries.results,
    progress: edit ? null : progress,
  });
});

/** PATCH /api/portal/training/:slug (admin): change settings, save the draft lesson, or archive (active: false). */
export const onRequestPatch = portal(async ({ env, data, params, request }) => {
  requireAdmin(data.member);
  const m = await moduleBySlug(env.DB, slugOf(params));
  const body = await readJson(request, 300_000);
  const set = readSettings(body, (k) => k in body, { str, int, bool, date });
  if ("draft" in body) {
    try {
      set.draft = JSON.stringify(readBlocks(body.draft, true));
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
  }
  if ("active" in body) set.active = bool(body, "active") ? 1 : 0;
  const cols = Object.keys(set);
  if (!cols.length) throw new HttpError(400, "Nothing to change.");
  await env.DB.batch([
    env.DB.prepare(`UPDATE advanced_training_modules SET ${cols.map((c, i) => `${c} = ?${i + 2}`).join(", ")}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1`).bind(m.id, ...cols.map((c) => set[c])),
    audit(env.DB, data.member.email, "active" in body && !set.active ? "archive" : "update", "training_module", m.id, { fields: cols.filter((c) => c !== "draft").concat("draft" in set ? ["lesson"] : []) }),
  ]);
  return json({ ok: true });
});
