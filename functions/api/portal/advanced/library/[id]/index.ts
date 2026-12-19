import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { DOC_COLUMNS, docsSetup, readLink, toProps, trashDocPage, updateDocPage } from "../../../../../../server/advanced/notion-docs.ts";
import type { D1Database } from "../../../../../../server/advanced/types.ts";
import { str } from "../../../../../../server/advanced/validate.ts";
import { isDocCategory, LIBRARY_LIMITS } from "../../../../../../web/components/portal-advanced/library-rules.ts";

async function docRow(db: D1Database, id: number) {
  const doc = await db.prepare(`SELECT ${DOC_COLUMNS}, notion_page_id FROM library_docs WHERE id = ?1`).bind(id).first<{ id: number; notion_page_id: string; title: string } & Record<string, unknown>>();
  if (!doc) throw new HttpError(404, "That document isn't in the library.");
  return doc;
}

/** GET /api/portal/library/:id : one document with its sections. */
export const onRequestGet = portal(async (ctx) => {
  const { notion_page_id: _page, ...doc } = await docRow(ctx.env.DB, idParam(ctx));
  const { results } = await ctx.env.DB.prepare("SELECT ref, anchor, title, depth, body FROM library_sections WHERE doc_id = ?1 ORDER BY ord").bind(doc.id).all();
  return json({ doc, sections: results });
});

/** PATCH (admin) { title?, category?, edition?, summary? }: changes the details, in Notion and here. The text is edited in Notion. */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  requireAdmin(data.member);
  if (!docsSetup(env)) throw new HttpError(409, "The Notion Docs database isn't connected on this copy of the portal.");
  const doc = await docRow(env.DB, idParam(ctx));
  const body = await readJson(request);
  if (body.category !== undefined && !isDocCategory(body.category)) throw new HttpError(400, "Choose a type from the list.");
  const d = {
    title: str(body, "title", { max: LIBRARY_LIMITS.title }),
    category: (body.category as string | undefined) ?? null,
    ...(body.edition !== undefined ? { edition: str(body, "edition", { max: 60 }) } : {}),
    ...(body.summary !== undefined ? { summary: str(body, "summary", { max: 500 }) } : {}),
    ...(body.link !== undefined ? { link: readLink(body) } : {}),
  };
  await updateDocPage(env, doc.notion_page_id, toProps(d));
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE library_docs SET title = COALESCE(?2, title), category = COALESCE(?3, category),
         edition = CASE WHEN ?4 THEN ?5 ELSE edition END, summary = CASE WHEN ?6 THEN ?7 ELSE summary END,
         link = CASE WHEN ?8 THEN ?9 ELSE link END WHERE id = ?1`,
    ).bind(doc.id, d.title, d.category, "edition" in d ? 1 : 0, d.edition ?? null, "summary" in d ? 1 : 0, d.summary ?? null, "link" in d ? 1 : 0, d.link ?? null),
    audit(env.DB, data.member.email, "edit", "library_doc", doc.id, { fields: Object.keys(body) }),
  ]);
  const { notion_page_id: _page, ...after } = await docRow(env.DB, doc.id);
  return json({ doc: after });
});

/** DELETE (admin): moves the page to Notion's trash (it can be restored there for 30 days) and drops the portal's copy. */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  requireAdmin(data.member);
  if (!docsSetup(env)) throw new HttpError(409, "The Notion Docs database isn't connected on this copy of the portal.");
  const doc = await docRow(env.DB, idParam(ctx));
  await trashDocPage(env, doc.notion_page_id);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM library_sections WHERE doc_id = ?1").bind(doc.id),
    env.DB.prepare("DELETE FROM library_docs WHERE id = ?1").bind(doc.id),
    audit(env.DB, data.member.email, "remove", "library_doc", doc.id, { title: doc.title }),
  ]);
  return json({ ok: true });
});
