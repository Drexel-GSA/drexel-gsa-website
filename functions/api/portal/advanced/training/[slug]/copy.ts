import { audit } from "../../../../../../server/advanced/guard.ts";
import { json, portal, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { moduleBySlug } from "../../../../../../server/advanced/training.ts";

/** POST /api/portal/training/:slug/copy (admin): a new draft with the same lesson and settings, to adapt. */
export const onRequestPost = portal(async ({ env, data, params }) => {
  requireAdmin(data.member);
  const m = await moduleBySlug(env.DB, String(params.slug ?? ""));
  let slug = `${m.slug}-copy`.slice(0, 60);
  for (let n = 2; await env.DB.prepare("SELECT id FROM advanced_training_modules WHERE slug = ?1").bind(slug).first(); n++) slug = `${m.slug}-copy-${n}`.slice(0, 60);
  const [created] = await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO advanced_training_modules (slug, title, description, url, required, active, sort, draft, departments, due_on, minutes, pass_score, cover, category, due_days, updated_at) " +
        "SELECT ?2, substr('Copy of ' || title, 1, 150), description, url, required, 1, sort + 1, COALESCE(draft, blocks, '[]'), departments, NULL, minutes, pass_score, cover, category, due_days, strftime('%Y-%m-%dT%H:%M:%SZ', 'now') " +
        "FROM advanced_training_modules WHERE id = ?1 RETURNING id, slug, title",
    ).bind(m.id, slug),
    audit(env.DB, data.member.email, "copy", "training_module", m.id, { slug }),
  ]);
  return json({ module: created.results[0] }, 201);
});
