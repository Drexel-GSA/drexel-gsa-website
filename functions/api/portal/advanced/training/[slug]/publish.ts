import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { moduleBySlug, parse } from "../../../../../../server/advanced/training.ts";
import { bool } from "../../../../../../server/advanced/validate.ts";
import { fileIds, readBlocks } from "../../../../../../web/components/portal-advanced/training-rules.ts";

/**
 * POST /api/portal/training/:slug/publish (admin) { redo?: boolean }
 * The draft becomes what the board sees. With redo, earlier completions stop counting and everyone takes it again.
 * Files no lesson uses any more are deleted.
 */
export const onRequestPost = portal(async ({ env, data, params, request }) => {
  requireAdmin(data.member);
  const m = await moduleBySlug(env.DB, String(params.slug ?? ""));
  const body = await readJson(request);
  const redo = bool(body, "redo") ?? false;
  let blocks;
  try {
    blocks = readBlocks(JSON.parse(m.draft ?? m.blocks ?? "[]"));
  } catch (e) {
    throw new HttpError(400, `Not ready to publish: ${(e as Error).message}`);
  }
  if (!blocks.length && !m.url) throw new HttpError(400, "Add something to the lesson, or a link, before publishing.");
  const version = m.published_at ? m.version + 1 : m.version;
  const json_ = JSON.stringify(blocks);
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE advanced_training_modules SET blocks = ?2, draft = NULL, version = ?3, redo_from = CASE WHEN ?4 THEN ?3 ELSE redo_from END, active = 1, " +
        "published_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1",
    ).bind(m.id, json_, version, redo ? 1 : 0),
    audit(env.DB, data.member.email, "publish", "training_module", m.id, { version, redo }),
  ]);

  // Clean up files that neither this lesson nor any other one (copies share files) still uses.
  const { results: all } = await env.DB.prepare("SELECT blocks, draft, cover FROM advanced_training_modules").all<{ blocks: string | null; draft: string | null; cover: number | null }>();
  const used = new Set(all.flatMap((r) => [...fileIds(parse(r.blocks)), ...fileIds(parse(r.draft)), ...(r.cover ? [r.cover] : [])]));
  const { results: mine } = await env.DB.prepare("SELECT id, key FROM training_files WHERE module_id = ?1").bind(m.id).all<{ id: number; key: string }>();
  const unused = mine.filter((f) => !used.has(f.id));
  if (unused.length && env.TRAINING) {
    await env.TRAINING.delete(unused.map((f) => f.key));
    await env.DB.batch(unused.map((f) => env.DB.prepare("DELETE FROM training_files WHERE id = ?1").bind(f.id)));
  }
  return json({ ok: true, version, removed_files: unused.length });
});
