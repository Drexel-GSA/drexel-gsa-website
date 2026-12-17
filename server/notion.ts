/**
 * Reads the board's team database in Notion (never writes to it).
 * Needs NOTION_TOKEN (a read-only Notion connection shared with that one database) and NOTION_TEAM_SOURCE
 * (its data source id). Set both with `npm run notion:key`.
 */
import { BIO_MAX, COOP, LABELS, LEVELS, readGraduation, SHIRTS, type Profile, type ProfileField } from "../web/components/portal/profile-fields.ts";
import { HttpError } from "./http.ts";
import type { FileKind } from "./profile.ts";
import type { D1Database, Env, Member } from "./types.ts";
import { isDate } from "./validate.ts";

type Text = { plain_text: string }[];
type Prop =
  | { type: "title"; title: Text }
  | { type: "rich_text"; rich_text: Text }
  | { type: "email"; email: string | null }
  | { type: "phone_number"; phone_number: string | null }
  | { type: "number"; number: number | null }
  | { type: "select"; select: { name: string } | null }
  | { type: "multi_select"; multi_select: { name: string }[] }
  | { type: "date"; date: { start: string } | null }
  | { type: "files"; files: { name: string; type: string; file?: { url: string }; external?: { url: string } }[] };
export type NotionPage = { id: string; in_trash?: boolean; archived?: boolean; parent?: { data_source_id?: string }; properties: Record<string, Prop> };

export type Person = {
  page_id: string;
  name: string;
  email: string | null;
  department: string | null;
  title: string | null;
  status: string | null;
  profile: Partial<Profile>;
  photo: boolean;
  resume: boolean;
  notes: string[];
};

const bare = (id: string) => id.replace(/-/g, "").toLowerCase();
const apiUrl = (env: Env) => env.NOTION_API_URL?.trim() || "https://api.notion.com";

export function notionSetup(env: Env) {
  const token = env.NOTION_TOKEN?.trim();
  const source = env.NOTION_TEAM_SOURCE?.trim();
  return token && source ? { token, source } : null;
}

async function call<T>(env: Env, path: string, body: unknown, fetcher: typeof fetch): Promise<T> {
  const setup = notionSetup(env);
  if (!setup) throw new HttpError(409, "Notion isn't connected yet.");
  const res = await fetcher(`${apiUrl(env)}/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${setup.token}`, "notion-version": "2025-09-03", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!res) throw new HttpError(502, "Notion couldn't be reached. Please try again.");
  if (res.ok) return (await res.json()) as T;
  if (res.status === 401) throw new HttpError(502, "Notion didn't accept the saved key. Run npm run notion:key again.");
  if (res.status === 403 || res.status === 404) throw new HttpError(502, "The Notion key works, but it can't see the team database. In Notion, open the database, then ••• → Connections, and add your connection.");
  if (res.status === 429) throw new HttpError(503, "Notion is busy. Wait a minute and try again.");
  throw new HttpError(502, `Notion answered with an error (${res.status}). Please try again.`);
}

export async function listTeam(env: Env, fetcher: typeof fetch = fetch): Promise<Person[]> {
  const pages: NotionPage[] = [];
  let cursor: string | null = null;
  do {
    const r: { results: NotionPage[]; has_more: boolean; next_cursor: string | null } = await call(
      env,
      `data_sources/${encodeURIComponent(notionSetup(env)?.source ?? "")}/query`,
      { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) },
      fetcher,
    );
    pages.push(...r.results);
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && pages.length < 500);
  return pages.filter((p) => !p.in_trash && !p.archived).map(toPerson);
}

/** One page, refused unless it belongs to the team database. */
export async function getPage(env: Env, pageId: unknown, fetcher: typeof fetch = fetch): Promise<NotionPage> {
  if (typeof pageId !== "string" || !/^[0-9a-f]{32}$/.test(bare(pageId))) throw new HttpError(400, "That isn't a Notion page.");
  const page = await call<NotionPage>(env, `pages/${bare(pageId)}`, null, fetcher);
  if (bare(page.parent?.data_source_id ?? "") !== bare(notionSetup(env)!.source)) throw new HttpError(404, "That page isn't in the team database.");
  return page;
}

function text(p: Prop | undefined): string | null {
  if (!p) return null;
  const s =
    p.type === "title" ? p.title.map((t) => t.plain_text).join("")
    : p.type === "rich_text" ? p.rich_text.map((t) => t.plain_text).join("")
    : p.type === "email" ? p.email
    : p.type === "phone_number" ? p.phone_number
    : p.type === "number" ? p.number?.toString()
    : p.type === "select" ? p.select?.name
    : p.type === "multi_select" ? p.multi_select.map((o) => o.name).join(", ")
    : p.type === "date" ? p.date?.start
    : null;
  return s?.replace(/\s+/g, " ").trim() || null;
}

/** Keeps paragraph breaks, which text() folds into spaces. */
function paragraphs(p: Prop | undefined): string | null {
  if (p?.type !== "rich_text") return text(p);
  const s = p.rich_text.map((t) => t.plain_text).join("").replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n");
  return s.trim() || null;
}

const phone = (s: string) => {
  const d = s.replace(/\D/g, "");
  const us = d.length === 11 && d[0] === "1" ? d.slice(1) : d;
  return us.length === 10 ? `(${us.slice(0, 3)}) ${us.slice(3, 6)}-${us.slice(6)}` : s;
};
const pick = <T extends string>(options: readonly T[], s: string | null) => options.find((o) => o.toLowerCase() === s?.toLowerCase()) ?? null;

export function toPerson(page: NotionPage): Person {
  const get = (name: string) => text(page.properties[name]);
  const files = (name: string) => {
    const p = page.properties[name];
    return p?.type === "files" && p.files.length > 0;
  };
  const notes: string[] = [];
  const profile: Partial<Profile> = {};
  const set = (f: ProfileField, raw: string | null, value: string | null, max = 300) => {
    if (raw && !value) notes.push(`${LABELS[f]} “${raw.slice(0, 40)}” couldn't be read. Add it by hand.`);
    if (value) profile[f] = value.slice(0, max);
  };
  const plain = (f: ProfileField, from: string, max: number) => set(f, get(from), get(from), max);

  plain("first_name", "First name", 60);
  plain("last_name", "Last name", 60);
  plain("college", "Department", 200);
  plain("dietary", "Dietary Restrictions", 300);
  plain("cuisine", "Fav Cuisine", 120);
  plain("hobbies", "Fav hobby", 300);
  const bio = paragraphs(page.properties["Short Bio"]);
  set("bio", bio, bio, BIO_MAX);
  if (bio && bio.length > BIO_MAX) notes.push(`The bio is over ${BIO_MAX.toLocaleString("en-US")} characters, so the end was left out.`);
  const level = get("Level");
  set("level", level, pick(LEVELS, level));
  const graduation = get("Graduation");
  set("graduation", graduation, graduation && readGraduation(graduation));
  const coop = get("Co-op");
  set("coop", coop, pick(COOP, coop?.replace(/^yes\s+/i, "") ?? null));
  const shirt = get("Shirt Size");
  set("shirt", shirt, pick(SHIRTS, shirt?.split(",")[0].trim() ?? null));
  const dob = get("DOB")?.slice(0, 10) ?? null;
  set("dob", dob, dob && isDate(dob) ? dob : null);
  const number = get("Number");
  set("phone", number, number && number.replace(/\D/g, "").length >= 7 ? phone(number) : null, 30);

  const department = get("GSA_Department");
  const email = get("Email")?.toLowerCase() ?? null;
  return {
    page_id: page.id,
    name: (get("Full name") ?? [get("First name"), get("Last name")].filter(Boolean).join(" ")).slice(0, 100),
    email: email && /^[^\s@<>()",;:]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : null,
    department: department?.toLowerCase() === "executive board" ? "Executive" : department,
    title: get("Role")?.slice(0, 100) ?? null,
    status: get("Status"),
    profile,
    photo: files("Headshot"),
    resume: files("Resume"),
    notes,
  };
}

export type Known = Pick<Member, "id" | "name" | "email" | "department" | "title" | "active"> & Partial<Profile> & { notion_page_id: string | null; photo: string | null; resume: string | null };
export type Change = { field: ProfileField | "name" | "department" | "title"; from: string | null; to: string };
export type Plan = { person: Person; action: "add" | "update" | "same" | "skip"; reason: string | null; match: Known | null; changes: Change[] };

export async function loadKnown(db: D1Database): Promise<Known[]> {
  const file = (kind: FileKind) => `(SELECT version FROM member_files f WHERE f.member_id = m.id AND f.kind = '${kind}') AS ${kind}`;
  const { results } = await db
    .prepare(`SELECT p.*, m.id, m.name, m.email, m.department, m.title, m.active, ${file("photo")}, ${file("resume")} FROM members m LEFT JOIN member_profiles p ON p.member_id = m.id`)
    .all<Known>();
  return results;
}

/** What importing one person would do. Blank cells in Notion never erase something in the portal. */
export function plan(person: Person, known: Known[]): Plan {
  const skip = (reason: string, match: Known | null = null): Plan => ({ person, action: "skip", reason, match, changes: [] });
  const status = person.status?.toLowerCase();
  if (status === "vacant") return skip("Vacant position");
  if (status === "inactive") return skip("Marked inactive in Notion");
  if (!person.name) return skip("No name in Notion");
  const match =
    known.find((k) => k.notion_page_id && bare(k.notion_page_id) === bare(person.page_id)) ??
    known.find((k) => person.email && k.email.toLowerCase() === person.email) ??
    known.find((k) => k.active && !k.notion_page_id && k.name.trim().toLowerCase() === person.name.toLowerCase()) ??
    null;
  if (match && !match.active) return skip("Left the board in the portal", match);
  if (!match && !person.email) return skip("No usable email in Notion");

  const next: Record<string, string | null | undefined> = { name: person.name, department: person.department, title: person.title, ...person.profile };
  const changes = Object.entries(next).flatMap(([field, to]): Change[] => {
    const from = (match as Record<string, unknown> | null)?.[field] ?? null;
    return to && to !== from ? [{ field: field as Change["field"], from: from as string | null, to }] : [];
  });
  const newFiles = (person.photo && !match?.photo) || (person.resume && !match?.resume);
  return { person, action: !match ? "add" : changes.length || newFiles ? "update" : "same", reason: null, match, changes };
}

const FILE_HOSTS = /(^|\.)(amazonaws\.com|notion\.so|notion\.com|notion-static\.com|notionusercontent\.com)$/;

/** Downloads a headshot or resume stored in Notion. Files that are only linked from other websites are refused. */
export async function fetchNotionFile(env: Env, page: NotionPage, kind: Exclude<FileKind, "fun">, fetcher: typeof fetch = fetch) {
  const p = page.properties[kind === "photo" ? "Headshot" : "Resume"];
  const f = p?.type === "files" ? p.files[0] : undefined;
  const url = f?.file?.url ?? f?.external?.url;
  if (!f || !url) throw new HttpError(404, "There is no file there in Notion.");
  const u = new URL(url);
  const test = env.NOTION_API_URL ? new URL(env.NOTION_API_URL).host === u.host : false;
  if (!test && (u.protocol !== "https:" || !FILE_HOSTS.test(u.hostname))) throw new HttpError(422, "The file is linked from another website. Upload it by hand.");
  const res = await fetcher(url, { redirect: "manual" }).catch(() => null);
  if (!res?.ok || !res.body) throw new HttpError(502, "Notion didn't send the file. Please try again.");
  if (Number(res.headers.get("content-length") ?? 0) > 25_000_000) throw new HttpError(413, "The file is over 25 MB.");
  return { body: res.body, name: f.name };
}
