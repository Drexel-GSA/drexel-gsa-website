import { forDepartment, isCategory, readBlocks, type Block } from "../../web/components/portal-advanced/training-rules.ts";
import { HttpError } from "./http.ts";
import type { D1Database } from "./types.ts";

export type ModuleRow = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  url: string | null;
  required: number;
  active: number;
  sort: number;
  blocks: string | null;
  draft: string | null;
  departments: string | null;
  due_on: string | null;
  minutes: number | null;
  pass_score: number;
  version: number;
  redo_from: number;
  published_at: string | null;
  updated_at: string | null;
  cover: number | null;
  category: string | null;
  due_days: number | null;
};

/** Completions that still count: made on or after the version from which everyone had to take it again. */
export const VALID_COMPLETIONS =
  "SELECT c.member_id, c.module_id, c.completed_at, c.version FROM advanced_training_completions c JOIN advanced_training_modules t ON t.id = c.module_id WHERE c.version >= t.redo_from";

export const parse = (json: string | null): Block[] => {
  if (!json) return [];
  try {
    return readBlocks(JSON.parse(json), true);
  } catch {
    return [];
  }
};

/** Required, published training, and who has finished all of it that applies to them. */
export async function trainingStatus(db: D1Database) {
  const [mods, done, legacy, legacyDone] = await Promise.all([
    db.prepare("SELECT id, departments FROM advanced_training_modules WHERE active = 1 AND required = 1 AND published_at IS NOT NULL").all<{ id: number; departments: string | null }>(),
    db.prepare(VALID_COMPLETIONS).all<{ member_id: number; module_id: number }>(),
    db.prepare("SELECT id FROM training_modules WHERE active = 1 AND required = 1").all<{ id: number }>(),
    db.prepare("SELECT member_id, module_id FROM training_completions").all<{ member_id: number; module_id: number }>(),
  ]);
  const have = new Set(done.results.map((d) => `${d.member_id}:${d.module_id}`));
  const legacyHave = new Set(legacyDone.results.map(d => `${d.member_id}:${d.module_id}`));
  /** Both catalogs count; no completion credit is transferred by matching titles or slugs. */
  return (person: { id: number; department: string | null }): boolean | null => {
    const mine = mods.results.filter((m) => forDepartment(m.departments, person.department));
    return mine.length || legacy.results.length ? mine.every((m) => have.has(`${person.id}:${m.id}`)) && legacy.results.every(m => legacyHave.has(`${person.id}:${m.id}`)) : null;
  };
}

export async function moduleBySlug(db: D1Database, slug: string) {
  const m = await db.prepare("SELECT * FROM advanced_training_modules WHERE slug = ?1").bind(slug).first<ModuleRow>();
  if (!m) throw new HttpError(404, "No such training.");
  return m;
}

/** Visible to learners: active and published. Admins also see drafts. */
export const visible = (m: ModuleRow, admin: boolean) => Boolean(m.active) && (admin || m.published_at !== null);

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
export const RESERVED = new Set(["files"]);

/** Settings an admin can change. Only the fields present are returned, so the same reader serves create and edit. */
export function readSettings(body: Record<string, unknown>, has: (k: string) => boolean, v: {
  str: (b: Record<string, unknown>, f: string, o: { max: number; required?: boolean }) => string | null;
  int: (b: Record<string, unknown>, f: string, o: { min: number; max: number }) => number | null;
  bool: (b: Record<string, unknown>, f: string) => boolean | null;
  date: (b: Record<string, unknown>, f: string) => string | null;
}) {
  const out: Record<string, string | number | null> = {};
  if (has("title")) out.title = v.str(body, "title", { max: 150, required: true });
  if (has("description")) out.description = v.str(body, "description", { max: 500 });
  if (has("url")) {
    const url = v.str(body, "url", { max: 500 });
    if (url && !/^https:\/\//.test(url)) throw new HttpError(400, "The link must start with https://");
    out.url = url;
  }
  if (has("required")) out.required = v.bool(body, "required") ? 1 : 0;
  if (has("departments")) out.departments = v.str(body, "departments", { max: 300 });
  if (has("due_on")) out.due_on = v.date(body, "due_on");
  if (has("due_days")) out.due_days = v.int(body, "due_days", { min: 1, max: 365 });
  if (has("category")) {
    const c = body.category ?? null;
    if (c !== null && c !== "" && !isCategory(c)) throw new HttpError(400, "That isn't one of the training categories.");
    out.category = c || null;
  }
  if (has("minutes")) out.minutes = v.int(body, "minutes", { min: 1, max: 600 });
  if (has("pass_score")) out.pass_score = v.int(body, "pass_score", { min: 0, max: 100 }) ?? 80;
  if (has("cover")) out.cover = v.int(body, "cover", { min: 1, max: 1e9 });
  if (has("sort")) out.sort = v.int(body, "sort", { min: 0, max: 10_000 }) ?? 100;
  return out;
}
