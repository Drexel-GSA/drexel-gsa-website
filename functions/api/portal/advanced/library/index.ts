import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { createDocPage, DOC_COLUMNS, docsSetup, lastDocsSync, readLink, saveDoc } from "../../../../../server/advanced/notion-docs.ts";
import { str } from "../../../../../server/advanced/validate.ts";
import { isDocCategory, LIBRARY_LIMITS, parseSections, type DocCategory } from "../../../../../web/components/portal-advanced/library-rules.ts";

/** GET /api/portal/library : every document, for anyone on the board, and how the last sync with Notion went. */
export const onRequestGet = portal(async ({ env }) => {
  const { results } = await env.DB.prepare(`SELECT ${DOC_COLUMNS} FROM library_docs ORDER BY category, title`).all();
  return json({ connected: Boolean(docsSetup(env)), docs: results, last: await lastDocsSync(env.DB) });
});

/**
 * POST /api/portal/library (admin) { title, category, edition?, summary?, text? }: adds a document to the Notion Docs
 * database. `text` is split into numbered sections, written to the page as headings. The file is sent next, to /:id/file.
 */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  if (!docsSetup(env)) throw new HttpError(409, "The Notion Docs database isn't connected on this copy of the portal.");
  const body = await readJson(request, LIBRARY_LIMITS.text + 20_000);
  const title = str(body, "title", { max: LIBRARY_LIMITS.title, required: true })!;
  if (body.category !== undefined && !isDocCategory(body.category)) throw new HttpError(400, "Choose a type from the list.");
  const d = { title, category: (body.category as DocCategory | undefined) ?? "other", edition: str(body, "edition", { max: 60 }), summary: str(body, "summary", { max: 500 }), link: readLink(body) };
  const raw = typeof body.text === "string" ? body.text.replace(/[\f\v]/g, "\n") : "";
  if (raw.length > LIBRARY_LIMITS.text) throw new HttpError(413, "That text is too long. Split the document into parts.");
  const sections = raw.trim() ? parseSections(raw) : [];
  const page = await createDocPage(env, d, sections);
  // The page changed again as its text went in, so the next sync reads it back from Notion (notion_edited stays empty).
  const id = await saveDoc(env.DB, page.id, { ...d, file_name: null, notion_url: page.url ?? null }, null, sections);
  await audit(env.DB, data.member.email, "add", "library_doc", id, { sections: sections.length }).run();
  const doc = await env.DB.prepare(`SELECT ${DOC_COLUMNS} FROM library_docs WHERE id = ?1`).bind(id).first();
  return json({ doc }, 201);
});

