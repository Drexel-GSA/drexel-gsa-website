import { HttpError, idParam, portal } from "../../../../../../server/advanced/http.ts";

/** GET /api/portal/training/files/:id : a lesson file, for anyone on the board. Pictures show in the page; the rest download. */
export const onRequestGet = portal(async (ctx) => {
  const { env } = ctx;
  if (!env.TRAINING) throw new HttpError(404, "Not found.");
  const f = await env.DB.prepare("SELECT key, name, type FROM training_files WHERE id = ?1").bind(idParam(ctx)).first<{ key: string; name: string; type: string }>();
  const obj = f && (await env.TRAINING.get(f.key));
  if (!f || !obj) throw new HttpError(404, "Not found.");
  const image = f.type.startsWith("image/");
  return new Response(obj.body, {
    headers: {
      "content-type": f.type,
      "content-length": String(obj.size),
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "x-robots-tag": "noindex",
      "cache-control": "private, max-age=86400",
      "content-disposition": `${image ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    },
  });
});
