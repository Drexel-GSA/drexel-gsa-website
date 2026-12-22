import { advancedNotionSetup } from "./notion-config.ts";
/**
 * Documents kept in the Notion Docs database. Notion holds them: the file in the File column, the text in the page,
 * one heading per section. The portal keeps a copy (library_docs, library_sections) for reading, searching and linking,
 * refreshed by syncDocs, and sends its own changes (add, edit details, replace the file, remove) straight to Notion.
 */
import { HttpError } from "./http.ts";
import type { D1Database, Env } from "./types.ts";
import { getState, setState } from "./notion-calendar.ts";
import { str } from "./validate.ts";
import { categoryFromLabel, categoryLabel, LIBRARY_LIMITS, readHeading, slugify, withAnchors, type DocSection } from "../../web/components/portal-advanced/library-rules.ts";

export const DOC_COLUMNS = "id, slug, title, category, edition, summary, file_name, link, notion_url, sections, synced_at";

export function docsSetup(env: Env) {
  return advancedNotionSetup(env, "docs");
}

const api = (env: Env) => `${env.NOTION_API_URL?.trim() || "https://api.notion.com"}/v1/`;

async function call<T>(env: Env, method: string, path: string, body: unknown, fetcher: typeof fetch, form?: FormData): Promise<T> {
  const setup = docsSetup(env);
  if (!setup) throw new HttpError(409, "The Notion Docs database isn't connected yet.");
  const headers: Record<string, string> = { authorization: `Bearer ${setup.token}`, "notion-version": "2025-09-03" };
  if (!form) headers["content-type"] = "application/json";
  const res = await fetcher(api(env) + path, { method, redirect: "manual", headers, body: form ?? (body ? JSON.stringify(body) : undefined) }).catch(() => null);
  if (!res) throw new HttpError(502, "Notion couldn't be reached.");
  if (res.ok) return (await res.json()) as T;
  if (res.status === 401) throw new HttpError(502, "Notion didn't accept the saved key.");
  if (res.status === 403) throw new HttpError(502, "The Notion connection can't change the Docs database. Give it Read, Update and Insert content in Notion's integration settings.");
  if (res.status === 404) throw new HttpError(404, "Notion can't find that. In Notion, open the Docs database, then ••• → Connections, and add the portal's connection.");
  if (res.status === 413) throw new HttpError(413, "Notion refused the file as too large. Keep documents under 5 MB.");
  if (res.status === 429) throw new HttpError(503, "Notion is busy. Try again in a minute.");
  const detail = ((await res.json().catch(() => null)) as { message?: string } | null)?.message;
  throw new HttpError(502, `Notion answered with an error (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}.`);
}

// ---- Notion blocks <-> sections ----

type RichText = { plain_text?: string; text?: { content: string } };
export type Block = { id: string; type: string; has_children?: boolean; [type: string]: unknown };

const plain = (b: Block) => ((b[b.type] as { rich_text?: RichText[] } | undefined)?.rich_text ?? []).map((r) => r.plain_text ?? r.text?.content ?? "").join("");

/** Rich text in pieces of at most 2000 characters, as Notion requires. */
export function rich(text: string) {
  const out: { type: "text"; text: { content: string } }[] = [];
  for (let i = 0; i < text.length && out.length < 100; i += 2000) out.push({ type: "text", text: { content: text.slice(i, i + 2000) } });
  return out;
}

const block = (type: string, text: string, children?: unknown[]) => ({ object: "block", type, [type]: { rich_text: rich(text), ...(children?.length ? { children } : {}) } });

/** The blocks for a page: a heading per section (§1 → heading 1, §1.1 → heading 2, deeper → heading 3), then its text. */
export function toBlocks(sections: DocSection[]): unknown[] {
  const out: unknown[] = [];
  for (const s of sections) {
    out.push(block(`heading_${Math.min(3, s.depth)}`, s.ref ? `${s.ref} ${s.title}` : s.title));
    let lastBullet: { bulleted_list_item: { children?: unknown[] } } | null = null;
    for (const para of s.body.split("\n\n").filter(Boolean)) {
      if (para.startsWith("• ")) {
        const b = block("bulleted_list_item", para.slice(2)) as unknown as { bulleted_list_item: { children?: unknown[] } };
        out.push(b);
        lastBullet = b;
      } else if (para.startsWith("◦ ") && lastBullet) {
        (lastBullet.bulleted_list_item.children ??= []).push(block("bulleted_list_item", para.slice(2)));
      } else {
        out.push(block("paragraph", para.replace(/^◦ /, "")));
        lastBullet = null;
      }
    }
  }
  return out;
}

/** Sections from a page's blocks: each heading starts one. Text before the first heading becomes an "Introduction". */
export function fromBlocks(blocks: (Block & { children?: Block[] })[]): DocSection[] {
  const out: DocSection[] = [];
  let paras: string[] = [];
  let numbered = 0;
  const close = () => {
    const body = paras.join("\n\n").trim().slice(0, LIBRARY_LIMITS.body);
    if (out.length) out[out.length - 1].body = body;
    else if (body) out.push({ ref: "", title: "Introduction", depth: 1, body });
    paras = [];
  };
  for (const b of blocks) {
    const level = /^heading_(\d)$/.exec(b.type)?.[1];
    if (level) {
      close();
      out.push({ ...readHeading(plain(b), Number(level)), body: "" });
      numbered = 0;
      continue;
    }
    const t = plain(b).trim();
    numbered = b.type === "numbered_list_item" ? numbered + 1 : 0;
    if (b.type === "bulleted_list_item") paras.push(`• ${t}`);
    else if (b.type === "numbered_list_item") paras.push(`${numbered}. ${t}`);
    else if (b.type === "to_do") paras.push(`${(b.to_do as { checked?: boolean }).checked ? "☑" : "☐"} ${t}`);
    else if (t) paras.push(t);
    if (b.type === "table") {
      // A table reads as one line per row, its cells joined: "8 weeks · Submit the event form · Event Lead".
      for (const row of b.children ?? []) {
        const cells = ((row.table_row as { cells?: RichText[][] } | undefined)?.cells ?? []).map((c) => c.map((r) => r.plain_text ?? r.text?.content ?? "").join("").trim());
        if (cells.some(Boolean)) paras.push(`• ${cells.filter(Boolean).join(" · ")}`);
      }
      continue;
    }
    for (const c of b.children ?? []) {
      const ct = plain(c).trim();
      if (ct) paras.push(c.type === "bulleted_list_item" || c.type === "numbered_list_item" ? `◦ ${ct}` : ct);
    }
  }
  close();
  return out.slice(0, LIBRARY_LIMITS.sections);
}

async function children(env: Env, id: string, fetcher: typeof fetch) {
  const all: Block[] = [];
  let cursor: string | null = null;
  do {
    const r: { results: Block[]; has_more: boolean; next_cursor: string | null } = await call(env, "GET", `blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${encodeURIComponent(cursor)}` : ""}`, null, fetcher);
    all.push(...r.results);
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && all.length < 3000);
  return all;
}

/** A page's blocks, with one level of nested list items (sub-bullets). At most 25 nested lookups per page. */
async function pageBlocks(env: Env, id: string, fetcher: typeof fetch) {
  const top = await children(env, id, fetcher);
  let budget = 25;
  const out: (Block & { children?: Block[] })[] = [];
  for (const b of top) {
    const nest = b.has_children && /list_item|toggle|paragraph|quote|callout|table|column_list/.test(b.type) && budget-- > 0;
    out.push(nest ? { ...b, children: await children(env, b.id, fetcher) } : b);
  }
  return out;
}

// ---- Notion page <-> portal document ----

type Prop = { type: string; url?: string | null; title?: RichText[]; rich_text?: RichText[]; select?: { name: string } | null; files?: { name: string; type: string; file?: { url: string }; external?: { url: string } }[] };
export type DocPage = { id: string; last_edited_time: string; url?: string; in_trash?: boolean; archived?: boolean; properties: Record<string, Prop> };

const textOf = (p: Prop | undefined) => (p?.title ?? p?.rich_text ?? []).map((r) => r.plain_text ?? r.text?.content ?? "").join("").trim() || null;

export function fromPage(page: DocPage) {
  const file = page.properties.File?.files?.[0];
  return {
    title: textOf(page.properties.Name) ?? "Untitled document",
    category: categoryFromLabel(page.properties.Type?.select?.name),
    edition: textOf(page.properties.Edition),
    summary: textOf(page.properties.Summary),
    file_name: file?.name ?? null,
    link: safeLink(page.properties.Link?.url),
    notion_url: page.url ?? null,
  };
}

/** Only web links: anything else typed into the Link column is ignored. */
export const safeLink = (u: string | null | undefined) => (u && /^https:\/\/\S+$/i.test(u.trim()) ? u.trim().slice(0, 2000) : null);

/** A web link from a request, or null; anything that isn't an https address is refused. */
export function readLink(body: Record<string, unknown>): string | null {
  const v = str(body, "link", { max: 2000 });
  if (v && !safeLink(v)) throw new HttpError(400, "The link must be a web address starting with https://");
  return v;
}

export function toProps(d: { title?: string | null; category?: string | null; edition?: string | null; summary?: string | null; link?: string | null }) {
  const p: Record<string, unknown> = {};
  if (d.title) p.Name = { title: rich(d.title) };
  if (d.category) p.Type = { select: { name: categoryLabel(d.category) } };
  if (d.edition !== undefined) p.Edition = { rich_text: rich(d.edition ?? "") };
  if (d.summary !== undefined) p.Summary = { rich_text: rich(d.summary ?? "") };
  if (d.link !== undefined) p.Link = { url: d.link || null };
  return p;
}

async function listPages(env: Env, fetcher: typeof fetch) {
  const pages: DocPage[] = [];
  let cursor: string | null = null;
  do {
    const r: { results: DocPage[]; has_more: boolean; next_cursor: string | null } = await call(env, "POST", `data_sources/${encodeURIComponent(docsSetup(env)!.source)}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }, fetcher);
    pages.push(...r.results);
    if (r.has_more && (!r.next_cursor || r.next_cursor === cursor)) throw new HttpError(502, "Incomplete Notion document listing; no changes made.");
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && pages.length < 1000);
  if (cursor) throw new HttpError(409, "Notion document listing exceeds the safe limit; no changes made.");
  return pages.filter((p) => !p.in_trash && !p.archived);
}

async function freeSlug(db: D1Database, title: string) {
  const base = slugify(title);
  // Not LIKE: D1 refuses LIKE patterns longer than about 50 characters, and slugs can be 60.
  const taken = new Set((await db.prepare("SELECT slug FROM library_docs WHERE slug = ?1 OR substr(slug, 1, length(?1) + 1) = ?1 || '-'").bind(base).all<{ slug: string }>()).results.map((r) => r.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/** Saves a document's details and, when given, its sections. Returns the portal id. */
export async function saveDoc(db: D1Database, pageId: string, d: ReturnType<typeof fromPage>, edited: string | null, sections: DocSection[] | null): Promise<number> {
  const existing = await db.prepare("SELECT id FROM library_docs WHERE notion_page_id = ?1").bind(pageId).first<{ id: number }>();
  const cols = [d.title, d.category, d.edition, d.summary, d.file_name, d.notion_url, d.link];
  let id: number;
  if (existing) {
    id = existing.id;
    await db
      .prepare(`UPDATE library_docs SET title = ?2, category = ?3, edition = ?4, summary = ?5, file_name = ?6, notion_url = COALESCE(?7, notion_url), link = ?8, notion_edited = CASE WHEN ?10 = 1 THEN notion_edited ELSE ?9 END, synced_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1`)
      .bind(id, ...cols, edited, sections ? 1 : 0)
      .run();
  } else {
    const row = await db
      .prepare(`INSERT INTO library_docs (notion_page_id, slug, title, category, edition, summary, file_name, notion_url, link, notion_edited) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) RETURNING id`)
      .bind(pageId, await freeSlug(db, d.title), ...cols, sections ? null : edited)
      .first<{ id: number }>();
    id = row!.id;
  }
  if (sections) {
    const rows = withAnchors(sections);
    await db.batch([
      db.prepare("DELETE FROM library_sections WHERE doc_id = ?1").bind(id),
      db.prepare("UPDATE library_docs SET sections = ?2, notion_edited = ?3 WHERE id = ?1").bind(id, rows.length, edited),
      ...rows.map((s, i) => db.prepare("INSERT INTO library_sections (doc_id, ord, ref, anchor, title, depth, body) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)").bind(id, i, s.ref, s.anchor, s.title, s.depth, s.body)),
    ]);
  }
  return id;
}

export type DocsSync = { added: number; updated: number; removed: number; pending: number; problems: string[]; at: string };

/** Each sync stops reading changed pages after about this many requests to Notion, to stay within the platform's limit on outside requests. */
const REQUESTS_PER_SYNC = 40;

/** Brings the portal's copy in line with the Docs database: new and changed pages read again, removed ones dropped. */
export async function syncDocs(env: Env, db: D1Database, fetcher: typeof fetch = fetch): Promise<DocsSync> {
  let calls = 0;
  const counted: typeof fetch = (input, init) => {
    calls++;
    return fetcher(input, init);
  };
  const pages = await listPages(env, counted);
  const known = new Map(
    (await db.prepare("SELECT id, notion_page_id, notion_edited FROM library_docs").all<{ id: number; notion_page_id: string; notion_edited: string | null }>()).results.map((r) => [r.notion_page_id, r]),
  );
  const result: DocsSync = { added: 0, updated: 0, removed: 0, pending: 0, problems: [], at: new Date().toISOString() };
  for (const page of pages) {
    const had = known.get(page.id);
    known.delete(page.id);
    if (had && had.notion_edited === page.last_edited_time) continue;
    if (calls >= REQUESTS_PER_SYNC) {
      result.pending++;
      continue;
    }
    // One page that can't be read or saved is reported, and the rest still sync.
    try {
      const sections = fromBlocks(await pageBlocks(env, page.id, counted));
      await saveDoc(db, page.id, fromPage(page), page.last_edited_time, sections);
      if (had) result.updated++;
      else result.added++;
    } catch (e) {
      result.problems.push(`${fromPage(page).title}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
  }
  for (const [pageId, gone] of known) {
    if (calls >= REQUESTS_PER_SYNC) { result.pending++; continue; }
    // Missing query results, permission failures and inaccessible pages are not proof of deletion.
    let remote: DocPage;
    try { remote = await call<DocPage>(env, "GET", `pages/${encodeURIComponent(pageId)}`, null, counted); }
    catch { result.problems.push("A previously synced document is inaccessible; retained for administrator review."); continue; }
    if (!remote.in_trash && !remote.archived) { result.problems.push("A previously synced document was missing from the listing; retained for administrator review."); continue; }
    await db.batch([db.prepare("DELETE FROM library_sections WHERE doc_id = ?1").bind(gone.id), db.prepare("DELETE FROM library_docs WHERE id = ?1").bind(gone.id)]);
    result.removed++;
  }
  await setState(db, "docs_last", JSON.stringify(result));
  return result;
}

export const lastDocsSync = async (db: D1Database) => {
  const raw = await getState(db, "docs_last");
  return raw ? (JSON.parse(raw) as DocsSync) : null;
};

// ---- changes from the portal ----

/** Creates the Notion page: details as columns, sections as headings and text. Long documents are sent 100 blocks at a time. */
export async function createDocPage(env: Env, d: { title: string; category: string; edition: string | null; summary: string | null; link?: string | null }, sections: DocSection[], fetcher: typeof fetch = fetch) {
  const blocks = toBlocks(sections);
  const page = await call<DocPage>(env, "POST", "pages", { parent: { type: "data_source_id", data_source_id: docsSetup(env)!.source }, properties: toProps(d), children: blocks.slice(0, 100) }, fetcher);
  for (let i = 100; i < blocks.length; i += 100) await call(env, "PATCH", `blocks/${page.id}/children`, { children: blocks.slice(i, i + 100) }, fetcher);
  return page;
}

export const updateDocPage = (env: Env, pageId: string, props: Record<string, unknown>, fetcher: typeof fetch = fetch) => call<DocPage>(env, "PATCH", `pages/${pageId}`, { properties: props }, fetcher);

export async function trashDocPage(env: Env, pageId: string, fetcher: typeof fetch = fetch) {
  await call(env, "PATCH", `pages/${pageId}`, { in_trash: true }, fetcher).catch((e: unknown) => {
    if (!(e instanceof HttpError && e.status === 404)) throw e;
  });
}

/** Uploads a file to Notion and puts it in the page's File column, replacing what was there. */
export async function attachFile(env: Env, pageId: string, bytes: Uint8Array, name: string, type: string, fetcher: typeof fetch = fetch) {
  const up = await call<{ id: string }>(env, "POST", "file_uploads", { mode: "single_part", filename: name, content_type: type }, fetcher);
  const form = new FormData();
  form.append("file", new Blob([bytes as BlobPart], { type }), name);
  await call(env, "POST", `file_uploads/${up.id}/send`, null, fetcher, form);
  return updateDocPage(env, pageId, { File: { files: [{ type: "file_upload", file_upload: { id: up.id }, name }] } }, fetcher);
}

const FILE_HOSTS = /(^|\.)(amazonaws\.com|notion\.so|notion\.com|notion-static\.com|notionusercontent\.com)$/;

/** The page's file, fetched fresh from Notion (its links expire after an hour). Files only linked from other sites are refused. */
export async function fetchDocFile(env: Env, pageId: string, fetcher: typeof fetch = fetch) {
  const page = await call<DocPage>(env, "GET", `pages/${pageId}`, null, fetcher);
  const f = page.properties.File?.files?.[0];
  const url = f?.file?.url ?? f?.external?.url;
  if (!f || !url) throw new HttpError(404, "This document has no file in Notion.");
  const u = new URL(url);
  const test = env.NOTION_API_URL ? new URL(env.NOTION_API_URL).host === u.host : false;
  if (!test && (u.protocol !== "https:" || !FILE_HOSTS.test(u.hostname))) throw new HttpError(422, "The file is linked from another website; open it from Notion.");
  const res = await fetcher(url, { redirect: "manual" }).catch(() => null);
  if (!res?.ok || !res.body) throw new HttpError(502, "Notion didn't send the file. Please try again.");
  return { body: res.body, name: f.name, size: res.headers.get("content-length") };
}
