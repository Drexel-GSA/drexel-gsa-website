/**
 * In-portal notifications. Each helper returns statements to run in the same batch as the change itself,
 * so a notification only exists if the change happened.
 */
import type { D1Database, D1PreparedStatement } from "./types.ts";

export type Note = { kind: string; title: string; body?: string | null; section?: string | null };

/** One notification per active member matched by the WHERE clause. Never notifies the person acting. */
export function notifyWhere(db: D1Database, where: string, params: unknown[], actorEmail: string, n: Note): D1PreparedStatement {
  const offset = params.length;
  return db
    .prepare(
      `INSERT INTO notifications (member_id, kind, title, body, section)
       SELECT id, ?${offset + 1}, ?${offset + 2}, ?${offset + 3}, ?${offset + 4} FROM members
        WHERE active = 1 AND lower(email) <> lower(?${offset + 5}) AND (${where})`,
    )
    .bind(...params, n.kind, n.title.slice(0, 200), n.body?.slice(0, 500) ?? null, n.section ?? null, actorEmail);
}

export const notifyEmail = (db: D1Database, email: string, actorEmail: string, n: Note) => notifyWhere(db, "lower(email) = lower(?1)", [email], actorEmail, n);
export const notifyMember = (db: D1Database, memberId: number, actorEmail: string, n: Note) => notifyWhere(db, "id = ?1", [memberId], actorEmail, n);

/** People who can publish a section: admins, plus Communications unless the section is admin-only. */
export const notifyPublishers = (db: D1Database, adminsOnly: boolean, actorEmail: string, n: Note) =>
  notifyWhere(db, adminsOnly ? "role = 'admin'" : "role = 'admin' OR department = 'Communications'", [], actorEmail, n);

/** Old read notifications are removed so the table stays small. */
export const prune = (db: D1Database) =>
  db.prepare("DELETE FROM notifications WHERE created_at < strftime('%Y-%m-%dT%H:%M:%SZ','now','-90 days')");
