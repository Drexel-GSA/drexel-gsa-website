import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { moduleBySlug } from "../../../../../../server/advanced/training.ts";
import { LIMITS, sniffTraining } from "../../../../../../web/components/portal-advanced/training-rules.ts";

/** POST /api/portal/training/:slug/files (admin): the raw file as the body, its name in x-file-name. Stored in R2. */
export const onRequestPost = portal(async ({ env, data, params, request }) => {
  requireAdmin(data.member);
  if (!env.TRAINING) throw new HttpError(503, "File storage isn't set up yet. Lessons can still use text, video links and quizzes.");
  const m = await moduleBySlug(env.DB, String(params.slug ?? ""));
  const tooBig = () => new HttpError(413, "That file is too large. Keep lesson files under 20 MB; put long videos on SharePoint and link them.");
  if (Number(request.headers.get("content-length") ?? 0) > LIMITS.file) throw tooBig();
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > LIMITS.file) throw tooBig();
  if (!bytes.length) throw new HttpError(400, "That file is empty.");
  let name = "file";
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, "").slice(0, 120) || name;
  } catch {
    // Keep the default name.
  }
  const kind = sniffTraining(bytes, name);
  if (!kind) throw new HttpError(415, "Lessons can hold pictures (JPG, PNG, GIF, WebP), PDFs, and PowerPoint, Word or Excel files.");
  const key = `training/${m.id}/${crypto.randomUUID()}`;
  await env.TRAINING.put(key, bytes, { httpMetadata: { contentType: kind.type } });
  const [created] = await env.DB.batch([
    env.DB.prepare("INSERT INTO training_files (module_id, key, name, type, size, uploaded_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING id, name, type, size").bind(
      m.id,
      key,
      name,
      kind.type,
      bytes.length,
      data.member.email,
    ),
    audit(env.DB, data.member.email, "upload", "training_file", m.id, { type: kind.type, size: bytes.length }),
  ]);
  return json({ file: created.results[0] }, 201);
});
