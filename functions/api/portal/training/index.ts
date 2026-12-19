import { pageScope, scopeMatches } from "../../../../server/action-guard.ts";
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { QUESTS } from "../../../../server/quests.ts";
import { bool, int, str } from "../../../../server/validate.ts";

type Module = { id: number; slug: string; title: string; description: string | null; url: string | null; required: number; sort: number };

/**
 * GET /api/portal/training : active modules and the signed-in member's completions.
 * Admins also get the full matrix (every active member × every module).
 */
export const onRequestGet = portal(async ({ env, data }) => {
  const { results: modules } = await env.DB.prepare(
    "SELECT id, slug, title, description, url, required, sort FROM training_modules WHERE active = 1 ORDER BY sort, title",
  ).all<Module>();
  const { results: mine } = await env.DB.prepare("SELECT module_id, completed_at FROM training_completions WHERE member_id = ?1")
    .bind(data.member.id)
    .all<{ module_id: number; completed_at: string }>();
  let matrix: unknown = null;
  if (data.member.role === "admin") {
    const [members, done] = await env.DB.batch([
      env.DB.prepare("SELECT id, name, department FROM members WHERE active = 1 ORDER BY department, name"),
      env.DB.prepare("SELECT member_id, module_id, completed_at FROM training_completions"),
    ]);
    const scope=pageScope(data,"training");
    const visible=(members.results as {id:number;name:string;department:string|null}[]).filter(m=>scopeMatches(data,scope,{department:m.department,memberId:m.id as number}));
    const ids=new Set(visible.map(m=>m.id));
    matrix=scope==="own"?null:{members:visible,completions:(done.results as {member_id:number;module_id:number;completed_at:string}[]).filter(r=>ids.has(r.member_id))};
  }
  const quests = new Set(QUESTS.map((q) => q.slug));
  const { results: progress } = await env.DB.prepare("SELECT slug, passed FROM quest_progress WHERE member_id = ?1").bind(data.member.id).all<{ slug: string; passed: number }>();
  const levels = Object.fromEntries(QUESTS.map((q) => [q.slug, q.levels.length]));
  return json({ modules: modules.map((m) => ({ ...m, quest: quests.has(m.slug) ? { levels: levels[m.slug], passed: progress.find((p) => p.slug === m.slug)?.passed ?? 0 } : null })), completed: mine, matrix });
});

/** POST /api/portal/training (admin): add a module. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request);
  const title = str(body, "title", { max: 150, required: true })!;
  const slug = (str(body, "slug", { max: 60 }) ?? title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug) throw new HttpError(400, "Give the module a title with letters or numbers.");
  const url = str(body, "url", { max: 500 });
  if (url && !/^https:\/\//.test(url)) throw new HttpError(400, "Url must start with https://");
  const values = {
    slug,
    title,
    description: str(body, "description", { max: 500 }),
    url,
    required: bool(body, "required") ?? true,
    sort: int(body, "sort", { min: 0, max: 10_000 }) ?? 100,
  };
  if (await env.DB.prepare("SELECT id FROM training_modules WHERE slug = ?1").bind(slug).first()) {
    throw new HttpError(409, "A module with that name already exists.");
  }
  const [created] = await env.DB.batch([
    env.DB.prepare("INSERT INTO training_modules (slug, title, description, url, required, sort) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING *").bind(
      values.slug,
      values.title,
      values.description,
      values.url,
      values.required ? 1 : 0,
      values.sort,
    ),
    audit(env.DB, data.member.email, "create", "training_module", null, { slug }),
  ]);
  return json({ module: created.results[0] }, 201);
});

