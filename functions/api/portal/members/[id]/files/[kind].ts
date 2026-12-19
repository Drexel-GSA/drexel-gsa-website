import { pageScope, requireMemberScope } from "../../../../../../server/action-guard.ts";
import { audit } from "../../../../../../server/guard.ts";
import { HttpError, idParam, json, portal } from "../../../../../../server/http.ts";
import { MAX_FILE, mayEdit, sniff, type FileKind } from "../../../../../../server/profile.ts";
import type { Member, PortalContext } from "../../../../../../server/types.ts";

function kindParam(ctx: PortalContext): FileKind {
  const k = ctx.params.kind;
  if (k !== "photo" && k !== "resume") throw new HttpError(404, "Not found.");
  return k;
}

/** GET: photos for anyone on the board; a resume only for its owner and admins. */
export const onRequestGet = portal(async (ctx) => {
  const id = idParam(ctx);
  const kind = kindParam(ctx);
  const scope = pageScope(ctx.data,"team");
  await requireMemberScope(ctx.env.DB,ctx.data,scope,id);
  if (kind === "resume" && (!mayEdit(ctx.data.member, id) || (scope !== "all" && ctx.data.member.id !== id))) throw new HttpError(403, "Only the person and portal admins can open a resume.");
  const f = await ctx.env.DB.prepare("SELECT type, name, data, version FROM member_files WHERE member_id = ?1 AND kind = ?2")
    .bind(id, kind)
    .first<{ type: string; name: string | null; data: number[]; version: string }>();
  if (!f) throw new HttpError(404, "Not found.");
  const headers: Record<string, string> = {
    "content-type": f.type,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "x-robots-tag": "noindex",
    // Photo addresses carry a version, so the browser may keep them. Resumes are never kept.
    "cache-control": "no-store",
  };
  if (kind === "resume") headers["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(f.name ?? "resume.pdf")}`;
  return new Response(new Uint8Array(f.data), { headers });
});

/** PUT: the raw file as the body. Its real type is read from its contents. */
export const onRequestPut = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const id = idParam(ctx);
  const kind = kindParam(ctx);
  const scope = pageScope(data,"team","edit");
  await requireMemberScope(env.DB,data,scope,id);
  if (scope !== "all" && id !== data.member.id) throw new HttpError(403,"Only you can change your private files.");
  if (!mayEdit(data.member, id)) throw new HttpError(403, "You can only change your own profile.");
  const target = await env.DB.prepare("SELECT * FROM members WHERE id = ?1").bind(id).first<Member>();
  if (!target?.active) throw new HttpError(404, "Not found.");
  const tooBig = () => new HttpError(413, `That file is too large. ${kind === "resume" ? "Save the resume as a PDF under 1.9 MB." : "Use a photo under 1.9 MB."}`);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE) throw tooBig();
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_FILE) throw tooBig();
  const type = sniff(bytes);
  if (kind === "photo" && type !== "image/jpeg" && type !== "image/png") throw new HttpError(415, "The headshot must be a JPG or PNG.");
  if (kind === "resume" && type !== "application/pdf") throw new HttpError(415, "The resume must be a PDF.");
  let name: string | null = null;
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, "").slice(0, 120) || null;
  } catch {
    // A badly encoded name is not worth refusing the file for.
  }
  const version = crypto.randomUUID().slice(0, 8);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO member_files (member_id, kind, type, name, size, data, version) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (member_id, kind) DO UPDATE SET " +
        "type = excluded.type, name = excluded.name, size = excluded.size, data = excluded.data, version = excluded.version, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')",
    ).bind(id, kind, type, name, bytes.length, bytes.buffer, version),
    audit(env.DB, data.member.email, "upload", kind, id),
  ]);
  return json({ version, size: bytes.length });
});

export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  const id = idParam(ctx);
  const kind = kindParam(ctx);
  const scope = pageScope(data,"team","edit");
  await requireMemberScope(env.DB,data,scope,id);
  if (scope !== "all" && id !== data.member.id) throw new HttpError(403,"Only you can change your private files.");
  if (!mayEdit(data.member, id)) throw new HttpError(403, "You can only change your own profile.");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM member_files WHERE member_id = ?1 AND kind = ?2").bind(id, kind),
    audit(env.DB, data.member.email, "remove", kind, id),
  ]);
  return json({ ok: true });
});

