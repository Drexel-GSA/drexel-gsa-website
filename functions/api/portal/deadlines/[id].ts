import { audit } from "../../../../server/guard.ts";
import { levelOf, readEntry } from "../../../../server/calendar.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../server/http.ts";
import type { D1Database, Member } from "../../../../server/types.ts";
import { bool } from "../../../../server/validate.ts";
import { later, pushEntry, trashPage } from "../../../../server/notion-calendar.ts";
import { canChange, type Entry } from "../../../../web/components/portal/calendar-rules.ts";

async function load(db: D1Database, id: number) {
  const row = await db.prepare("SELECT * FROM deadlines WHERE id = ?1").bind(id).first<Entry>();
  if (!row) throw new HttpError(404, "Not found.");
  return row;
}

async function mayChange(db: D1Database, member: Member, ...departments: (string | null)[]) {
  const level = await levelOf(db, member);
  if (!departments.every((d) => canChange(level, member.department, d))) {
    throw new HttpError(403, level === "view" ? "You can see the calendar but not change it." : "You can change your own department's dates. Ask an admin about this one.");
  }
}

/** PATCH /api/portal/deadlines/:id : change any of its fields, or { done }. Moving it to another department needs rights to both. */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const id = idParam(ctx);
  const current = await load(env.DB, id);
  const body = await readJson(request);
  const next = readEntry(body, current);
  await mayChange(env.DB, data.member, current.department, next.department);
  let done = bool(body, "done");
  // Done and the "Done" stage go together for events.
  if (done === null && "stage" in body && next.kind === "event") done = next.stage === "done" ? true : current.stage === "done" ? false : null;
  if (done !== null && next.kind === "event") next.stage = done ? "done" : next.stage === "done" ? "approved" : next.stage;
  const cols = Object.keys(next) as (keyof typeof next)[];
  const n = cols.length;
  const [updated] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE deadlines SET ${cols.map((c, i) => `${c} = ?${i + 1}`).join(", ")}, updated_by = ?${n + 1}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), ` +
        `done_at = CASE WHEN ?${n + 2} IS NULL THEN done_at WHEN ?${n + 2} = 1 THEN COALESCE(done_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) ELSE NULL END, ` +
        `done_by = CASE WHEN ?${n + 2} IS NULL THEN done_by WHEN ?${n + 2} = 1 THEN COALESCE(done_by, ?${n + 1}) ELSE NULL END ` +
        `WHERE id = ?${n + 3} RETURNING *`,
    ).bind(...cols.map((c) => next[c]), data.member.email, done === null ? null : done ? 1 : 0, id),
    audit(env.DB, data.member.email, done === true ? "complete" : done === false ? "reopen" : "update", "deadline", id, next),
  ]);
  await later(ctx, env.DB, () => pushEntry(env, env.DB, id, Object.keys(body)));
  return json({ deadline: { ...(updated.results[0] as Entry), can: true } });
});

/** DELETE /api/portal/deadlines/:id : anyone whose calendar level covers its department. */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  const id = idParam(ctx);
  const current = await load(env.DB, id);
  await mayChange(env.DB, data.member, current.department);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM deadlines WHERE id = ?1").bind(id),
    audit(env.DB, data.member.email, "delete", "deadline", id, { title: current.title, due_on: current.due_on }),
  ]);
  await later(ctx, env.DB, () => trashPage(env, (current as Entry & { notion_page_id?: string | null }).notion_page_id ?? null));
  return json({ ok: true });
});
