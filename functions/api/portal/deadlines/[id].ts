import { audit } from "../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../server/http.ts";
import type { D1Database } from "../../../../server/types.ts";
import { bool, date, email, str } from "../../../../server/validate.ts";

type Row = { id: number; title: string; due_on: string; owner_email: string | null; notes: string | null; department: string | null; done_at: string | null; created_by: string };

async function load(db: D1Database, id: number) {
  const row = await db.prepare("SELECT * FROM deadlines WHERE id = ?1").bind(id).first<Row>();
  if (!row) throw new HttpError(404, "Not found.");
  return row;
}

/** PATCH /api/portal/deadlines/:id : { done?, title?, due_on?, owner_email?, notes?, department? } */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const id = idParam(ctx);
  const current = await load(env.DB, id);
  const body = await readJson(request);
  const done = bool(body, "done");
  const next = {
    title: str(body, "title", { max: 200 }) ?? current.title,
    due_on: date(body, "due_on") ?? current.due_on,
    owner_email: "owner_email" in body ? email(body, "owner_email") : current.owner_email,
    notes: "notes" in body ? str(body, "notes", { max: 1000 }) : current.notes,
    department: "department" in body ? str(body, "department", { max: 100 }) : current.department,
  };
  const [updated] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE deadlines SET title = ?1, due_on = ?2, owner_email = ?3, notes = ?4, department = ?8, " +
        "done_at = CASE WHEN ?5 IS NULL THEN done_at WHEN ?5 = 1 THEN COALESCE(done_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) ELSE NULL END, " +
        "done_by = CASE WHEN ?5 IS NULL THEN done_by WHEN ?5 = 1 THEN COALESCE(done_by, ?6) ELSE NULL END " +
        "WHERE id = ?7 RETURNING *",
    ).bind(next.title, next.due_on, next.owner_email, next.notes, done === null ? null : done ? 1 : 0, data.member.email, id, next.department),
    audit(env.DB, data.member.email, done === true ? "complete" : done === false ? "reopen" : "update", "deadline", id, next),
  ]);
  return json({ deadline: updated.results[0] });
});

/** DELETE /api/portal/deadlines/:id : the creator or an admin may delete. */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  const id = idParam(ctx);
  const current = await load(env.DB, id);
  if (data.member.role !== "admin" && current.created_by !== data.member.email) {
    throw new HttpError(403, "Only the person who added this deadline, or an admin, can delete it.");
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM deadlines WHERE id = ?1").bind(id),
    audit(env.DB, data.member.email, "delete", "deadline", id, { title: current.title, due_on: current.due_on }),
  ]);
  return json({ ok: true });
});

