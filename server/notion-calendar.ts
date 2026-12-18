/**
 * Keeps the portal calendar and the "Board calendar" database in Notion in step, both ways.
 * Needs NOTION_TOKEN (a connection that can read, insert and update content, shared with that database)
 * and NOTION_CALENDAR_SOURCE (the database's data source id).
 *
 * Portal changes go to Notion as they happen. Notion changes come back when the calendar is opened (at most every
 * couple of minutes) or when an admin syncs. If a date changed on both sides since the last sync, the newest change wins.
 */
import { CATEGORIES, KINDS, STAGES, type Entry } from "../web/components/portal/calendar-rules.ts";
import { readEntry } from "./calendar.ts";
import { audit } from "./guard.ts";
import { HttpError } from "./http.ts";
import type { D1Database, Env } from "./types.ts";

export const TZ = "America/New_York";
const WHOLE = "Whole board";
const ACTOR = "notion-sync";
const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

type Rich = { plain_text: string }[];
type Prop =
  | { type: "title"; title: Rich }
  | { type: "rich_text"; rich_text: Rich }
  | { type: "select"; select: { name: string } | null }
  | { type: "email"; email: string | null }
  | { type: "number"; number: number | null }
  | { type: "checkbox"; checkbox: boolean }
  | { type: "date"; date: { start: string; end: string | null; time_zone?: string | null } | null }
  | { type: string };
export type CalendarPage = { id: string; last_edited_time: string; in_trash?: boolean; archived?: boolean; properties: Record<string, Prop> };
export type Row = Entry & { updated_at: string | null; notion_page_id: string | null; notion_hash: string | null; notion_synced_at: string | null };

export function calendarSetup(env: Env) {
  const token = env.NOTION_TOKEN?.trim();
  const source = env.NOTION_CALENDAR_SOURCE?.trim();
  return token && source ? { token, source } : null;
}

async function call<T>(env: Env, method: string, path: string, body: unknown, fetcher: typeof fetch): Promise<T> {
  const setup = calendarSetup(env);
  if (!setup) throw new HttpError(409, "The Notion calendar isn't connected yet.");
  const res = await fetcher(`${env.NOTION_API_URL?.trim() || "https://api.notion.com"}/v1/${path}`, {
    method,
    headers: { authorization: `Bearer ${setup.token}`, "notion-version": "2025-09-03", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!res) throw new HttpError(502, "Notion couldn't be reached.");
  if (res.ok) return (await res.json()) as T;
  if (res.status === 401) throw new HttpError(502, "Notion didn't accept the saved key.");
  if (res.status === 403) throw new HttpError(502, "The Notion connection can't change the calendar. In Notion's integration settings, give it Read, Update and Insert content, and add it to the GSA Calendar page (••• → Connections).");
  if (res.status === 404) throw new HttpError(404, "Notion can't find that calendar page.");
  if (res.status === 429) throw new HttpError(503, "Notion is busy. Try again in a minute.");
  throw new HttpError(502, `Notion answered with an error (${res.status}).`);
}

// ---- portal entry <-> Notion properties ----

const label = <T extends { key: string; label: string }>(list: readonly T[], key: string | null) => list.find((x) => x.key === key)?.label ?? null;
const keyOf = <T extends { key: string; label: string }>(list: readonly T[], name: string | null) => list.find((x) => x.label.toLowerCase() === name?.toLowerCase() || x.key === name?.toLowerCase())?.key ?? null;
const CATS = CATEGORIES.map((c) => ({ key: c, label: c[0].toUpperCase() + c.slice(1) }));
const rich = (s: string | null) => ({ rich_text: s ? [{ type: "text", text: { content: s.slice(0, 2000) } }] : [] });

/** When a date ends late with no end time, Notion still needs a time; 23:59 stands for "no end time". */
const LATE = "23:59";

export function toProps(e: Entry) {
  let date: { start: string; end: string | null; time_zone?: string } = { start: e.due_on, end: e.end_on };
  if (e.start_time) {
    const end = e.end_time ? `${e.end_on ?? e.due_on}T${e.end_time}:00` : e.end_on ? `${e.end_on}T${LATE}:00` : null;
    date = { start: `${e.due_on}T${e.start_time}:00`, end, time_zone: TZ };
  }
  return {
    Name: { title: [{ type: "text", text: { content: e.title } }] },
    When: { date },
    Kind: { select: { name: label(KINDS, e.kind)! } },
    Stage: { select: e.stage ? { name: label(STAGES, e.stage)! } : null },
    Department: { select: { name: e.department ?? WHOLE } },
    Category: { select: { name: label(CATS, e.category)! } },
    Location: rich(e.location),
    Owner: { email: e.owner_email },
    Notes: rich(e.notes),
    Done: { checkbox: Boolean(e.done_at) || e.stage === "done" },
    "Portal ID": { number: e.id },
  };
}

/** A date or date-time from Notion as a day and an Eastern clock time. */
export function local(s: string, zone?: string | null): { day: string; time: string | null } {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { day: s, time: null };
  // With a time zone and no offset, Notion gives the local time in that zone. The board works in Eastern time.
  if (zone && !/(Z|[+-]\d{2}:\d{2})$/.test(s) && zone === TZ) return { day: s.slice(0, 10), time: s.slice(11, 16) };
  const d = new Date(zone && !/(Z|[+-]\d{2}:\d{2})$/.test(s) ? `${s}Z` : s);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

const text = (p: Prop | undefined): string | null => {
  if (!p) return null;
  const s = p.type === "title" ? (p as { title: Rich }).title.map((t) => t.plain_text).join("") : p.type === "rich_text" ? (p as { rich_text: Rich }).rich_text.map((t) => t.plain_text).join("") : p.type === "select" ? ((p as { select: { name: string } | null }).select?.name ?? "") : p.type === "email" ? ((p as { email: string | null }).email ?? "") : "";
  return s.trim() || null;
};

export type Parsed = { body: Record<string, unknown>; done: boolean; portalId: number | null; hash: string };

/** What a Notion page says, as fields the portal can check with readEntry. */
export function fromPage(page: CalendarPage): Parsed {
  const p = page.properties;
  const when = (p.When as { date?: { start: string; end: string | null; time_zone?: string | null } | null })?.date ?? null;
  const start = when ? local(when.start, when.time_zone) : null;
  const end = when?.end ? local(when.end, when.time_zone) : null;
  const stage = keyOf(STAGES, text(p.Stage));
  const kind = keyOf(KINDS, text(p.Kind)) ?? (stage ? "event" : "deadline");
  const department = text(p.Department);
  const body = {
    title: (text(p.Name) ?? "").slice(0, 200),
    kind,
    category: keyOf(CATS, text(p.Category)) ?? (kind === "event" ? "events" : "other"),
    stage,
    department: !department || department.toLowerCase() === WHOLE.toLowerCase() ? null : department,
    due_on: start?.day ?? null,
    end_on: end && end.day !== start?.day ? end.day : null,
    start_time: start?.time ?? null,
    end_time: end?.time && end.time !== LATE ? end.time : null,
    location: text(p.Location)?.slice(0, 200) ?? null,
    owner_email: text(p.Owner),
    notes: text(p.Notes)?.slice(0, 2000) ?? null,
  };
  const done = (p.Done as { checkbox?: boolean })?.checkbox === true || stage === "done";
  const n = (p["Portal ID"] as { number?: number | null })?.number;
  return { body, done, portalId: typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null, hash: JSON.stringify([body, done]) };
}

// ---- pushing one portal change ----

/**
 * Sends one portal date to Notion. If someone changed it in Notion since the last sync, those details are brought into
 * the portal first, so nothing is lost; details the portal has just changed (`touched`) are the newest and win.
 */
export async function pushEntry(env: Env, db: D1Database, id: number, touched: string[] = [], fetcher: typeof fetch = fetch) {
  if (!calendarSetup(env)) return;
  let row = await db.prepare("SELECT * FROM deadlines WHERE id = ?1").bind(id).first<Row>();
  if (!row) return;
  if (row.notion_page_id) {
    const current = await call<CalendarPage>(env, "GET", `pages/${row.notion_page_id}`, null, fetcher).catch((e: unknown) => (e instanceof HttpError && e.status === 404 ? null : Promise.reject(e)));
    if (!current || current.in_trash || current.archived) {
      row = { ...row, notion_page_id: null };
    } else {
      const parsed = fromPage(current);
      if (parsed.hash !== row.notion_hash) row = (await applyNotion(db, row, parsed, new Set(touched))) ?? row;
    }
  }
  const properties = toProps(row);
  const page = row.notion_page_id
    ? await call<CalendarPage>(env, "PATCH", `pages/${row.notion_page_id}`, { properties }, fetcher)
    : await call<CalendarPage>(env, "POST", "pages", { parent: { type: "data_source_id", data_source_id: calendarSetup(env)!.source }, properties }, fetcher);
  await db.prepare("UPDATE deadlines SET notion_page_id = ?1, notion_hash = ?2, notion_synced_at = ?3 WHERE id = ?4").bind(page.id, fromPage(page).hash, now(), id).run();
}

/** The details Notion changed since it last matched the portal (all of them if it never did). */
export function changedInNotion(previousHash: string | null, parsed: Parsed): { body: Record<string, unknown>; done: boolean | null } {
  let before: [Record<string, unknown>, boolean] | null = null;
  try {
    before = previousHash ? (JSON.parse(previousHash) as [Record<string, unknown>, boolean]) : null;
  } catch {
    before = null;
  }
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.body)) if (!before || JSON.stringify(before[0][k] ?? null) !== JSON.stringify(v ?? null)) body[k] = v;
  return { body, done: !before || before[1] !== parsed.done ? parsed.done : null };
}

/** Brings Notion's changed details into the portal, except any in `skip`. Returns the updated row. */
async function applyNotion(db: D1Database, row: Row, parsed: Parsed, skip: Set<string>): Promise<Row | null> {
  const changed = changedInNotion(row.notion_hash, parsed);
  for (const k of skip) delete changed.body[k];
  if (skip.has("done") || skip.has("stage")) changed.done = null;
  const v = readEntry(changed.body, row);
  let done = changed.done;
  if (done === null && "stage" in changed.body && v.kind === "event") done = v.stage === "done" ? true : row.stage === "done" ? false : null;
  if (done !== null && v.kind === "event") v.stage = done ? "done" : v.stage === "done" ? "approved" : v.stage;
  const t = now();
  const updated = await db
    .prepare(
      `UPDATE deadlines SET ${COLS.map((c, i) => `${c} = ?${i + 1}`).join(", ")}, updated_by = ?13, updated_at = ?14, notion_synced_at = ?14, notion_hash = ?15, ` +
        "done_at = CASE WHEN ?16 IS NULL THEN done_at WHEN ?16 = 1 THEN COALESCE(done_at, ?14) ELSE NULL END, done_by = CASE WHEN ?16 IS NULL THEN done_by WHEN ?16 = 1 THEN COALESCE(done_by, ?13) ELSE NULL END WHERE id = ?17 RETURNING *",
    )
    .bind(...COLS.map((c) => v[c]), ACTOR, t, parsed.hash, done === null ? null : done ? 1 : 0, row.id)
    .first<Row>();
  await audit(db, ACTOR, "update", "deadline", row.id, { title: v.title, from: "notion", fields: Object.keys(changed.body).concat(changed.done === null ? [] : ["done"]) }).run();
  return updated;
}

export async function trashPage(env: Env, pageId: string | null, fetcher: typeof fetch = fetch) {
  if (!calendarSetup(env) || !pageId) return;
  await call(env, "PATCH", `pages/${pageId}`, { in_trash: true }, fetcher).catch((e: unknown) => {
    if (!(e instanceof HttpError && e.status === 404)) throw e;
  });
}

/** Runs a Notion push after the response when the platform allows it, so saving in the portal never waits on Notion. */
export function later(ctx: { waitUntil?: (p: Promise<unknown>) => void }, db: D1Database, work: () => Promise<void>) {
  const p = work().catch(async (e: unknown) => {
    await setState(db, "calendar_error", `${now()} ${e instanceof Error ? e.message : String(e)}`);
  });
  if (ctx.waitUntil) ctx.waitUntil(p);
  else return p;
}

// ---- the two-way sync ----

export async function getState(db: D1Database, key: string) {
  return (await db.prepare("SELECT value FROM notion_sync WHERE key = ?1").bind(key).first<{ value: string }>())?.value ?? null;
}
export async function setState(db: D1Database, key: string, value: string | null) {
  if (value === null) await db.prepare("DELETE FROM notion_sync WHERE key = ?1").bind(key).run();
  else await db.prepare("INSERT INTO notion_sync (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(key, value).run();
}

export type SyncResult = { from_notion: number; to_notion: number; added: number; deleted: number; conflicts: number; problems: string[]; at: string };

async function listPages(env: Env, fetcher: typeof fetch) {
  const pages: CalendarPage[] = [];
  let cursor: string | null = null;
  do {
    const r: { results: CalendarPage[]; has_more: boolean; next_cursor: string | null } = await call<{ results: CalendarPage[]; has_more: boolean; next_cursor: string | null }>(env, "POST", `data_sources/${encodeURIComponent(calendarSetup(env)!.source)}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }, fetcher).catch((e: unknown) => {
      if (e instanceof HttpError && e.status === 404) throw new HttpError(502, "The portal's Notion connection can't see the Board calendar yet. In Notion, open the GSA Calendar page, then ••• → Connections, and add the portal's connection.");
      throw e;
    });
    pages.push(...r.results);
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && pages.length < 3000);
  return pages.filter((p) => !p.in_trash && !p.archived);
}

const COLS = ["title", "kind", "category", "due_on", "end_on", "start_time", "end_time", "location", "stage", "department", "owner_email", "notes"] as const;

export async function syncCalendar(env: Env, db: D1Database, fetcher: typeof fetch = fetch): Promise<SyncResult> {
  const out: SyncResult = { from_notion: 0, to_notion: 0, added: 0, deleted: 0, conflicts: 0, problems: [], at: now() };
  const pages = await listPages(env, fetcher);
  const rows = (await db.prepare("SELECT * FROM deadlines").all<Row>()).results;
  const byPage = new Map(rows.filter((r) => r.notion_page_id).map((r) => [r.notion_page_id!.replace(/-/g, ""), r]));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const seen = new Set<number>();
  const name = (p: Parsed) => String(p.body.title || "A date with no name");
  let budget = 120; // Notion allows about three calls a second; leave the rest for the next sync.

  for (const page of pages) {
    const parsed = fromPage(page);
    let row = byPage.get(page.id.replace(/-/g, ""));
    if (!row && parsed.portalId) {
      const linked = byId.get(parsed.portalId);
      if (linked && !linked.notion_page_id) row = linked;
      else if (!linked) {
        // Deleted in the portal while Notion was out of reach.
        if (budget-- > 0) await trashPage(env, page.id, fetcher);
        out.deleted++;
        continue;
      }
    }
    if (!row) {
      // Added in Notion.
      try {
        const v = readEntry(parsed.body, null);
        const created = await db
          .prepare(`INSERT INTO deadlines (${COLS.join(", ")}, created_by, updated_by, updated_at, notion_page_id, done_at, done_by) VALUES (${COLS.map((_, i) => `?${i + 1}`).join(", ")}, ?13, ?13, ?14, ?15, ?16, ?17) RETURNING *`)
          .bind(...COLS.map((c) => v[c]), ACTOR, now(), page.id, parsed.done ? now() : null, parsed.done ? ACTOR : null)
          .first<Row>();
        await audit(db, ACTOR, "create", "deadline", created!.id, { title: v.title, from: "notion" }).run();
        if (budget-- > 0) await pushEntry(env, db, created!.id, [], fetcher); // writes the Portal ID back
        out.added++;
      } catch (e) {
        out.problems.push(`"${name(parsed)}" in Notion wasn't added: ${(e as Error).message}`);
      }
      continue;
    }
    seen.add(row.id);
    const notionChanged = parsed.hash !== row.notion_hash;
    const portalChanged = !row.notion_synced_at || (row.updated_at ?? "") > row.notion_synced_at;
    if (notionChanged) {
      if (portalChanged) out.conflicts++;
      try {
        // Notion's changed details come in. If the portal also changed since the last sync, its other details stay,
        // and the merged date goes back to Notion.
        const merged = await applyNotion(db, row, parsed, new Set());
        out.from_notion++;
        if (portalChanged && merged && budget-- > 0) {
          await db.prepare("UPDATE deadlines SET notion_synced_at = NULL WHERE id = ?1").bind(row.id).run();
          await pushEntry(env, db, row.id, [], fetcher);
          out.to_notion++;
        }
      } catch (e) {
        out.problems.push(`"${name(parsed)}" wasn't updated from Notion: ${(e as Error).message}`);
      }
    } else if (portalChanged && budget-- > 0) {
      await pushEntry(env, db, row.id, [], fetcher);
      out.to_notion++;
    }
  }

  // Dates the portal has that Notion didn't list.
  const linkedCount = rows.filter((r) => r.notion_page_id).length;
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    if (budget <= 0) break;
    if (!row.notion_page_id) {
      await pushEntry(env, db, row.id, [], fetcher);
      budget--;
      out.to_notion++;
      continue;
    }
    // Never treat an empty answer as "everything was deleted".
    if (!pages.length && linkedCount > 1) {
      out.problems.push("Notion listed no dates, so nothing was deleted. Check that the connection can still see the calendar.");
      break;
    }
    budget--;
    const page = await call<CalendarPage>(env, "GET", `pages/${row.notion_page_id}`, null, fetcher).catch((e: unknown) => (e instanceof HttpError && e.status === 404 ? null : Promise.reject(e)));
    if (page && (page.in_trash || page.archived)) {
      await db.batch([db.prepare("DELETE FROM deadlines WHERE id = ?1").bind(row.id), audit(db, ACTOR, "delete", "deadline", row.id, { title: row.title, due_on: row.due_on, from: "notion" })]);
      out.deleted++;
    } else if (!page) {
      // Gone for good in Notion: unlink, and it goes back on the next sync.
      await db.prepare("UPDATE deadlines SET notion_page_id = NULL, notion_hash = NULL, notion_synced_at = NULL WHERE id = ?1").bind(row.id).run();
    }
  }
  return out;
}
