import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { parse, readSettings, RESERVED, slugify, VALID_COMPLETIONS, type ModuleRow } from "../../../../../server/advanced/training.ts";
import { bool, date, int, str } from "../../../../../server/advanced/validate.ts";
import { forDepartment, personalDue, quizzes } from "../../../../../web/components/portal-advanced/training-rules.ts";

/**
 * GET /api/portal/training : published training (admins also see drafts) and the signed-in member's completions.
 * Admins also get the whole board's progress.
 */
export const onRequestGet = portal(async ({ env, data }) => {
  const admin = data.member.role === "admin";
  const { results: rows } = await env.DB.prepare(
    `SELECT * FROM advanced_training_modules WHERE active = 1${admin ? "" : " AND published_at IS NOT NULL"} ORDER BY sort, title`,
  ).all<ModuleRow>();
  const modules = rows.map((m) => {
    const blocks = parse(m.blocks);
    return {
      id: m.id,
      slug: m.slug,
      title: m.title,
      description: m.description,
      url: m.url,
      required: m.required,
      sort: m.sort,
      departments: m.departments,
      due_on: m.due_on,
      due_days: m.due_days,
      my_due: personalDue(m.due_on, m.due_days, data.member.created_at),
      category: m.category,
      minutes: m.minutes,
      version: m.version,
      cover: m.cover,
      published: m.published_at !== null,
      unpublished_changes: admin && m.draft !== null && m.draft !== m.blocks,
      lesson: blocks.length > 0,
      quiz: quizzes(blocks).length,
      for_me: forDepartment(m.departments, data.member.department),
    };
  });
  const { results: mine } = await env.DB.prepare(`${VALID_COMPLETIONS} AND c.member_id = ?1`).bind(data.member.id).all<{ module_id: number; completed_at: string }>();
  let matrix: unknown = null;
  if (admin) {
    const [members, done] = await env.DB.batch([
      env.DB.prepare("SELECT id, name, department FROM members WHERE active = 1 ORDER BY department, name"),
      env.DB.prepare(VALID_COMPLETIONS),
    ]);
    matrix = { members: members.results, completions: done.results };
  }
  return json({ modules, completed: mine, matrix, files: Boolean(env.TRAINING) });
});

/** POST /api/portal/training (admin): start a new training. It stays a draft until it is published. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request);
  const settings = readSettings(body, (k) => k in body || k === "title", { str, int, bool, date });
  const slug = slugify(str(body, "slug", { max: 60 }) ?? String(settings.title));
  if (!slug || RESERVED.has(slug)) throw new HttpError(400, "Give the training a title with letters or numbers.");
  if (await env.DB.prepare("SELECT id FROM advanced_training_modules WHERE slug = ?1").bind(slug).first()) throw new HttpError(409, "A training with that name already exists.");
  // Old-style link-only modules (a title and a link) go straight to the board, as before.
  const publish = Boolean(settings.url) && body.draft === undefined;
  const cols = Object.keys(settings);
  const [created] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO advanced_training_modules (slug, ${cols.join(", ")}, draft, published_at, updated_at) VALUES (?1, ${cols.map((_, i) => `?${i + 2}`).join(", ")}, '[]', ${publish ? "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')" : "NULL"}, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) RETURNING id, slug, title`,
    ).bind(slug, ...cols.map((c) => settings[c])),
    audit(env.DB, data.member.email, "create", "training_module", null, { slug }),
  ]);
  return json({ module: created.results[0] }, 201);
});
