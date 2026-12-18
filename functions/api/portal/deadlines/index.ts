import { audit } from "../../../../server/guard.ts";
import { levelOf, readEntry } from "../../../../server/calendar.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { later, pushEntry } from "../../../../server/notion-calendar.ts";
import { canChange, CATEGORIES, type Entry } from "../../../../web/components/portal/calendar-rules.ts";

export { CATEGORIES };

/**
 * GET /api/portal/deadlines : what's still ahead, soonest first (done and cancelled left out), for Home and search.
 * ?all=1 : everything, for the calendar views and filters. Each entry says whether you may change it.
 */
export const onRequestGet = portal(async ({ env, request, data }) => {
  const all = new URL(request.url).searchParams.get("all") === "1" || new URL(request.url).searchParams.get("include_done") === "1";
  const [level, rows] = await Promise.all([
    levelOf(env.DB, data.member),
    env.DB.prepare(
      `SELECT * FROM deadlines ${all ? "" : "WHERE done_at IS NULL AND (stage IS NULL OR stage <> 'cancelled')"} ORDER BY due_on, start_time, id LIMIT 5000`,
    ).all<Entry>(),
  ]);
  const deadlines = rows.results.map(({ notion_hash: _h, ...d }: Entry & { notion_hash?: unknown }) => ({ ...d, can: canChange(level, data.member.department, d.department) }));
  return json({ deadlines, categories: CATEGORIES, level, department: data.member.department });
});

/** POST /api/portal/deadlines : add an entry, if your level lets you add one for that department. */
export const onRequestPost = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const body = await readJson(request);
  const values = readEntry(body, null);
  const level = await levelOf(env.DB, data.member);
  if (!canChange(level, data.member.department, values.department)) {
    throw new HttpError(403, level === "own" ? "You can add dates for your own department. Ask an admin to add this one, or to change your calendar level." : "You can see the calendar but not change it. Ask an admin if you need to.");
  }
  const cols = Object.keys(values) as (keyof typeof values)[];
  const [created] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO deadlines (${cols.join(", ")}, created_by, updated_by, updated_at) VALUES (${cols.map((_, i) => `?${i + 1}`).join(", ")}, ?${cols.length + 1}, ?${cols.length + 1}, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) RETURNING *`,
    ).bind(...cols.map((c) => values[c]), data.member.email),
    audit(env.DB, data.member.email, "create", "deadline", null, values),
  ]);
  const entry = created.results[0] as Entry;
  await later(ctx, env.DB, () => pushEntry(env, env.DB, entry.id));
  return json({ deadline: { ...entry, can: true } }, 201);
});
