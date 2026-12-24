/**
 * Sends Finance's spending requests to the "Spending" database in the GSA HQ Notion, so Finance can keep using
 * Notion views and the portal stays the place where requests are made and decided. One way only: portal to Notion.
 *
 * Needs ADVANCED_NOTION_ENABLED=true, NOTION_FINANCE_TOKEN (or NOTION_WRITE_TOKEN), shared with that database, and NOTION_FINANCE_SOURCE
 * (its data source id). Columns are matched by name, and only the ones the database has are filled, so Finance
 * decides which to keep. Receipts, notes and who asked never leave the portal.
 *
 * A row is found again by its "Portal ID" number, so renaming or moving pages in Notion is fine. Nothing in Notion
 * is ever deleted; a request removed in the portal stays there for Finance to archive.
 */
import { advancedNotionSetup } from "./notion-config.ts";
import { HttpError } from "./http.ts";
import type { D1Database, Env } from "./types.ts";

export const financeSetup = (env: Env) => advancedNotionSetup(env, "finance");

/** Column names the sync fills, and the kinds of Notion column each may be. The first is the page title. */
export const FINANCE_COLUMNS = [
  { name: "Item", types: ["title"] },
  { name: "Portal ID", types: ["number"] },
  { name: "Amount", types: ["number"] },
  { name: "Status", types: ["select", "status", "rich_text"] },
  { name: "Budget", types: ["select", "rich_text"] },
  { name: "Department", types: ["select", "rich_text"] },
  { name: "Fiscal year", types: ["select", "rich_text"] },
  { name: "Type", types: ["select", "rich_text"] },
  { name: "Vendor", types: ["rich_text", "select"] },
  { name: "Event date", types: ["date"] },
  { name: "PR number", types: ["rich_text"] },
  { name: "PR date", types: ["date"] },
  { name: "Paid on", types: ["date"] },
] as const;

const STATUS: Record<string, string> = { requested: "Requested", approved: "Approved", paid: "Paid", declined: "Declined" };

export type SpendRow = {
  id: number; item: string; vendor: string | null; amount_cents: number; status: string; kind: string | null;
  event_date: string | null; pr_number: string | null; pr_date: string | null; paid_on: string | null;
  budget: string; department: string | null; year: string;
  notion_page_id: string | null; notion_hash: string | null;
};

/** The values a row sends, by column name. Null clears the column in Notion. */
export function spendValues(r: SpendRow): Record<string, string | number | null> {
  return {
    "Item": r.item, "Portal ID": r.id, "Amount": Math.round(r.amount_cents) / 100,
    "Status": STATUS[r.status] ?? r.status, "Budget": r.budget, "Department": r.department, "Fiscal year": r.year,
    "Type": r.kind, "Vendor": r.vendor, "Event date": r.event_date?.slice(0, 10) ?? null,
    "PR number": r.pr_number, "PR date": r.pr_date?.slice(0, 10) ?? null, "Paid on": r.paid_on?.slice(0, 10) ?? null,
  };
}

/** A stable fingerprint, so unchanged rows aren't sent again. */
export function spendHash(v: Record<string, string | number | null>): string {
  return JSON.stringify(Object.keys(v).sort().map((k) => [k, v[k]]));
}

type Schema = Record<string, { type: string }>;

/** The columns this database has, with the type each will be written as, and the ones it lacks. */
export function matchColumns(schema: Schema) {
  const byLower = new Map(Object.entries(schema).map(([n, p]) => [n.toLowerCase(), { name: n, type: p.type }]));
  const use: { col: string; name: string; type: string }[] = [];
  const missing: string[] = [];
  for (const c of FINANCE_COLUMNS) {
    // The title column may be called anything; "Item" fills whichever one it is.
    const found = c.name === "Item" ? Object.entries(schema).find(([, p]) => p.type === "title")?.[0] : byLower.get(c.name.toLowerCase())?.name;
    const type = found ? schema[found].type : null;
    if (found && type && (c.types as readonly string[]).includes(type)) use.push({ col: c.name, name: found, type });
    else missing.push(c.name);
  }
  return { use, missing };
}

const text = (s: string) => [{ type: "text", text: { content: s.slice(0, 2000) } }];
const selectName = (s: string) => s.replace(/,/g, " ").slice(0, 100);

/** Notion properties for one row, written only into the columns the database has. */
export function toProperties(v: Record<string, string | number | null>, use: ReturnType<typeof matchColumns>["use"]) {
  const out: Record<string, unknown> = {};
  for (const { col, name, type } of use) {
    const x = v[col];
    if (type === "title") out[name] = { title: text(String(x ?? "Untitled")) };
    else if (type === "number") out[name] = { number: typeof x === "number" ? x : x == null ? null : Number(x) };
    else if (type === "rich_text") out[name] = { rich_text: x == null || x === "" ? [] : text(String(x)) };
    else if (type === "select") out[name] = { select: x == null || x === "" ? null : { name: selectName(String(x)) } };
    else if (type === "status") { if (x != null && x !== "") out[name] = { status: { name: String(x) } }; }
    else if (type === "date") out[name] = { date: x ? { start: String(x) } : null };
  }
  return out;
}

async function call<T>(env: Env, method: string, path: string, body: unknown, fetcher: typeof fetch): Promise<T> {
  const setup = financeSetup(env);
  if (!setup) throw new HttpError(409, "The Notion finance database isn't connected yet.");
  const res = await fetcher(`${env.NOTION_API_URL?.trim() || "https://api.notion.com"}/v1/${path}`, {
    method, redirect: "manual",
    headers: { authorization: `Bearer ${setup.token}`, "notion-version": "2025-09-03", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!res) throw new HttpError(502, "Notion couldn't be reached.");
  if (res.ok) return (await res.json()) as T;
  if (res.status === 401) throw new HttpError(502, "Notion didn't accept the saved key.");
  if (res.status === 403) throw new HttpError(502, "The Notion connection can't change the Spending database. Give it Read, Update and Insert content, and add it to that page (••• → Connections).");
  if (res.status === 404) throw new HttpError(502, "The portal's Notion connection can't see the Spending database. In Notion, open it, then ••• → Connections, and add the portal's connection.");
  if (res.status === 400) throw new HttpError(502, "Notion refused a value. Check that the Status and Type columns accept new options, then try again.");
  if (res.status === 429) throw new HttpError(503, "Notion is busy. Try again in a minute.");
  if (res.status >= 300 && res.status < 400) throw new HttpError(502, "Notion answered with a redirect; nothing was sent.");
  throw new HttpError(502, `Notion answered with an error (${res.status}).`);
}

type Page = { id: string; in_trash?: boolean; archived?: boolean; properties: Record<string, { type: string; number?: number | null }> };

export type FinanceSyncResult = { created: number; updated: number; unchanged: number; missing: string[]; problems: string[]; at: string };

const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

export async function syncFinance(env: Env, db: D1Database, fetcher: typeof fetch = fetch): Promise<FinanceSyncResult> {
  const setup = financeSetup(env);
  if (!setup) throw new HttpError(409, "The Notion finance database isn't connected yet.");
  const out: FinanceSyncResult = { created: 0, updated: 0, unchanged: 0, missing: [], problems: [], at: now() };

  const ds = await call<{ properties: Schema }>(env, "GET", `data_sources/${encodeURIComponent(setup.source)}`, null, fetcher);
  const { use, missing } = matchColumns(ds.properties ?? {});
  out.missing = missing;
  const idCol = use.find((u) => u.col === "Portal ID");
  if (!idCol) throw new HttpError(409, "Add a number column called \"Portal ID\" to the Spending database in Notion, then sync again. It's how the portal finds its rows.");

  // Existing pages by Portal ID, so rows are never added twice.
  const byId = new Map<number, string>();
  let cursor: string | null = null;
  let pages = 0;
  do {
    const r: { results: Page[]; has_more: boolean; next_cursor: string | null } = await call(env, "POST", `data_sources/${encodeURIComponent(setup.source)}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }, fetcher);
    for (const p of r.results) {
      const n = p.properties?.[idCol.name]?.number;
      if (!p.in_trash && !p.archived && typeof n === "number") byId.set(n, p.id);
    }
    if (r.has_more && (!r.next_cursor || r.next_cursor === cursor)) throw new HttpError(502, "Notion's list of spending rows was incomplete; nothing was sent.");
    cursor = r.has_more ? r.next_cursor : null;
    pages += r.results.length;
  } while (cursor && pages < 5000);
  if (cursor) throw new HttpError(409, "The Spending database has more rows than the portal syncs safely; nothing was sent.");

  const rows = (await db.prepare(
    `SELECT s.id, s.item, s.vendor, s.amount_cents, s.status, s.kind, s.event_date, s.pr_number, s.pr_date, s.paid_on,
            b.name AS budget, b.department, y.label AS year, s.notion_page_id, s.notion_hash
       FROM fin_spend s JOIN fin_budgets b ON b.id = s.budget_id JOIN fin_years y ON y.id = b.year_id
      ORDER BY s.id`).all<SpendRow>()).results;

  const fp = use.map((u) => u.name).join("|");
  for (const r of rows) {
    const values = spendValues(r);
    const hash = `${fp}#${spendHash(values)}`;
    const pageId = byId.get(r.id) ?? null;
    if (pageId && r.notion_hash === hash && r.notion_page_id?.replace(/-/g, "") === pageId.replace(/-/g, "")) { out.unchanged++; continue; }
    try {
      const properties = toProperties(values, use);
      const page = pageId
        ? await call<Page>(env, "PATCH", `pages/${pageId}`, { properties }, fetcher)
        : await call<Page>(env, "POST", "pages", { parent: { type: "data_source_id", data_source_id: setup.source }, properties }, fetcher);
      await db.prepare("UPDATE fin_spend SET notion_page_id = ?1, notion_hash = ?2, notion_synced_at = ?3 WHERE id = ?4").bind(page.id, hash, now(), r.id).run();
      if (pageId) out.updated++; else out.created++;
    } catch (e) {
      out.problems.push(`"${r.item}": ${e instanceof Error ? e.message : String(e)}`);
      if (e instanceof HttpError && e.status === 503) break;
    }
  }
  return out;
}
