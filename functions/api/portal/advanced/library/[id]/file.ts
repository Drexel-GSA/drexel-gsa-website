import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, idParam, json, portal, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { attachFile, docsSetup, fetchDocFile } from "../../../../../../server/advanced/notion-docs.ts";
import { LIBRARY_LIMITS } from "../../../../../../web/components/portal-advanced/library-rules.ts";
import type { D1Database } from "../../../../../../server/advanced/types.ts";
import { sniffTraining } from "../../../../../../web/components/portal-advanced/training-rules.ts";

const pageOf = async (db: D1Database, id: number) => {
  const row = await db.prepare("SELECT id, notion_page_id FROM library_docs WHERE id = ?1").bind(id).first<{ id: number; notion_page_id: string }>();
  if (!row) throw new HttpError(404, "That document isn't in the library.");
  return row;
};

const TYPES: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" };

/** GET /api/portal/library/:id/file : the document's file from Notion. PDFs and pictures open in the browser; ?download=1 saves instead. */
export const onRequestGet = portal(async (ctx) => {
  const { env, request } = ctx;
  if (!docsSetup(env)) throw new HttpError(404, "Not found.");
  const row = await pageOf(env.DB, idParam(ctx));
  const f = await fetchDocFile(env, row.notion_page_id);
  const ext = f.name.toLowerCase().split(".").pop() ?? "";
  const type = TYPES[ext] ?? "application/octet-stream";
  const show = !new URL(request.url).searchParams.has("download") && type !== "application/octet-stream";
  return new Response(f.body, {
    headers: {
      "content-type": type,
      ...(f.size ? { "content-length": f.size } : {}),
      "x-content-type-options": "nosniff",
      // Browsers won't show a PDF under a sandbox policy, so PDFs get one that still blocks everything else.
      "content-security-policy": type === "application/pdf" ? "default-src 'none'; object-src 'self'" : "default-src 'none'; sandbox",
      "x-robots-tag": "noindex",
      "cache-control": "private, max-age=300",
      "content-disposition": `${show ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    },
  });
});

/** POST (admin): the raw file as the body, its name in x-file-name. Uploaded to Notion into the page's File column, replacing the old file. */
export const onRequestPost = portal(async (ctx) => {
  const { env, request, data } = ctx;
  requireAdmin(data.member);
  if (!docsSetup(env)) throw new HttpError(409, "The Notion Docs database isn't connected on this copy of the portal.");
  const row = await pageOf(env.DB, idParam(ctx));
  const tooBig = () => new HttpError(413, "That file is too large: Notion takes files up to 5 MB. Compress the PDF, or put the file on SharePoint and link it in the Notion page.");
  if (Number(request.headers.get("content-length") ?? 0) > LIBRARY_LIMITS.file) throw tooBig();
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > LIBRARY_LIMITS.file) throw tooBig();
  if (!bytes.length) throw new HttpError(400, "That file is empty.");
  let name = "document";
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, "").slice(0, 120) || name;
  } catch {
    // Keep the default name.
  }
  const kind = sniffTraining(bytes, name);
  if (!kind) throw new HttpError(415, "Documents can be PDFs, Word, PowerPoint or Excel files, or pictures.");
  const page = await attachFile(env, row.notion_page_id, bytes, name, kind.type);
  await env.DB.batch([
    env.DB.prepare("UPDATE library_docs SET file_name = ?2, notion_edited = NULL WHERE id = ?1").bind(row.id, name),
    audit(env.DB, data.member.email, "upload", "library_doc", row.id, { type: kind.type, size: bytes.length }),
  ]);
  return json({ file: { name, type: kind.type, size: bytes.length }, notion_url: page.url ?? null }, 201);
});
