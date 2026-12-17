/** Board member profiles: reading, checking and saving them, plus headshots and resumes. */
import { ADMIN_FIELDS, BIO_MAX, BOARD_FIELDS, COOP, LABELS, LEVELS, PROFILE_FIELDS, readGraduation, SHIRTS, type Profile, type ProfileField } from "../web/components/portal/profile-fields.ts";
import { HttpError } from "./http.ts";
import type { D1Database, D1PreparedStatement, Member } from "./types.ts";
import { date, oneOf, str } from "./validate.ts";

/** D1 refuses rows over 2 MB. The browser shrinks photos before sending them. */
export const MAX_FILE = 1_900_000;
export type FileKind = "photo" | "resume" | "fun";

const MAX: Partial<Record<ProfileField, number>> = { first_name: 60, last_name: 60, college: 200, cuisine: 120, hobbies: 300, dietary: 300, bio: BIO_MAX, fun_fact: 300 };

/** Checks the profile fields present in a request. Fields that aren't sent stay as they are. */
export function readProfile(body: Record<string, unknown>, opts: { admin: boolean; today?: string }): Partial<Profile> {
  const out: Partial<Profile> = {};
  for (const f of PROFILE_FIELDS) {
    if (!(f in body)) continue;
    if (!opts.admin && (ADMIN_FIELDS as readonly string[]).includes(f)) throw new HttpError(403, `Only portal admins can change ${LABELS[f].toLowerCase()}.`);
    if (f === "level") out[f] = oneOf(body, f, LEVELS);
    else if (f === "coop") out[f] = oneOf(body, f, COOP);
    else if (f === "shirt") out[f] = oneOf(body, f, SHIRTS);
    else if (f === "dob") {
      const d = date(body, f);
      if (d && (d < "1930-01-01" || d > (opts.today ?? new Date().toISOString().slice(0, 10)))) throw new HttpError(400, "Date of birth must be in the past.");
      out[f] = d;
    } else if (f === "phone") {
      const p = str(body, f, { max: 30 });
      if (p && (!/^\+?[\d\s().-]+$/.test(p) || p.replace(/\D/g, "").length < 7)) throw new HttpError(400, "Phone must be a phone number.");
      out[f] = p;
    } else if (f === "graduation") {
      const g = str(body, f, { max: 40 });
      const term = g ? readGraduation(g) : null;
      if (g && !term) throw new HttpError(400, "Expected graduation must be a term and year, like Spring 2027.");
      out[f] = term;
    } else out[f] = str(body, f, { max: MAX[f]! });
  }
  return out;
}

/** Creates or updates the given fields only. Column names come from PROFILE_FIELDS, never from the request. */
export function saveProfile(db: D1Database, memberId: number, values: Partial<Profile> & { notion_page_id?: string }, by: string): D1PreparedStatement {
  const cols = [...PROFILE_FIELDS, "notion_page_id" as const].filter((c) => c in values);
  const all = ["member_id", "updated_by", ...cols];
  return db
    .prepare(
      `INSERT INTO member_profiles (${all.join(", ")}) VALUES (${all.map((_, i) => `?${i + 1}`).join(", ")}) ON CONFLICT (member_id) DO UPDATE SET ` +
        ["updated_by", ...cols].map((c) => `${c} = excluded.${c}`).join(", ") +
        ", updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')",
    )
    .bind(memberId, by, ...cols.map((c) => values[c] ?? null));
}

/** The whole profile for the person and admins; only the shared part for everyone else. */
export async function loadProfile(db: D1Database, memberId: number, full: boolean) {
  const fields = full ? PROFILE_FIELDS : BOARD_FIELDS;
  const row = await db.prepare(`SELECT ${fields.join(", ")} FROM member_profiles WHERE member_id = ?1`).bind(memberId).first<Partial<Profile>>();
  const resume = full ? await db.prepare("SELECT name, size, updated_at FROM member_files WHERE member_id = ?1 AND kind = 'resume'").bind(memberId).first() : null;
  return { profile: row ?? Object.fromEntries(fields.map((f) => [f, null])), resume };
}

export const mayEdit = (me: Member, id: number) => me.role === "admin" || me.id === id;

/** Recognizes a file by its first bytes, whatever its name or declared type says. */
export function sniff(b: Uint8Array): string | null {
  const at = (i: number, s: string) => [...s].every((ch, j) => b[i + j] === ch.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && at(1, "PNG")) return "image/png";
  if (at(0, "%PDF-")) return "application/pdf";
  return null;
}

/** Everything a person gave the portal, removed when they leave the board. */
export const forgetProfile = (db: D1Database, memberId: number) => [
  db.prepare("DELETE FROM member_profiles WHERE member_id = ?1").bind(memberId),
  db.prepare("DELETE FROM member_files WHERE member_id = ?1").bind(memberId),
];
