import { readAuto } from "../../../../../../server/advanced/checklists.ts";
import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { oneOf, str } from "../../../../../../server/advanced/validate.ts";

/**
 * PATCH /api/portal/checklists/steps/:id (admin): { title?, detail?, owner?, departments?, auto?, archived?: true, move?: "up" | "down" }
 * Removing a step archives it, so past ticks stay in the record.
 */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  requireAdmin(data.member);
  const id = idParam(ctx);
  const body = await readJson(request);
  const step = await env.DB.prepare("SELECT id, kind, sort FROM checklist_steps WHERE id = ?1 AND archived = 0").bind(id).first<{ kind: string; sort: number }>();
  if (!step) throw new HttpError(404, "Not found.");

  const move = oneOf(body, "move", ["up", "down"] as const);
  if (move) {
    const other = await env.DB.prepare(
      `SELECT id, sort FROM checklist_steps WHERE kind = ?1 AND archived = 0 AND id != ?2 AND (sort ${move === "up" ? "<" : ">"} ?3 OR (sort = ?3 AND id ${move === "up" ? "<" : ">"} ?2)) ORDER BY sort ${move === "up" ? "DESC" : "ASC"}, id ${move === "up" ? "DESC" : "ASC"} LIMIT 1`,
    )
      .bind(step.kind, id, step.sort)
      .first<{ id: number; sort: number }>();
    if (!other) return json({ ok: true });
    const [a, b] = other.sort === step.sort ? [other.sort + (move === "up" ? 1 : -1), step.sort] : [step.sort, other.sort];
    await env.DB.batch([
      env.DB.prepare("UPDATE checklist_steps SET sort = ?1 WHERE id = ?2").bind(a, other.id),
      env.DB.prepare("UPDATE checklist_steps SET sort = ?1 WHERE id = ?2").bind(b, id),
    ]);
    return json({ ok: true });
  }

  const sets: string[] = [];
  const binds: unknown[] = [];
  const changes: Record<string, unknown> = {};
  const set = (col: string, v: unknown) => {
    binds.push(v);
    sets.push(`${col} = ?${binds.length}`);
    changes[col] = v;
  };
  if ("title" in body) set("title", str(body, "title", { max: 150, required: true }));
  if ("detail" in body) set("detail", str(body, "detail", { max: 500 }));
  if ("owner" in body) set("owner", str(body, "owner", { max: 80 }));
  if ("departments" in body) set("departments", str(body, "departments", { max: 300 }));
  if ("auto" in body) set("auto", readAuto(body));
  if (body.archived === true) set("archived", 1);
  if (!sets.length) throw new HttpError(400, "Nothing to change.");
  binds.push(id);
  await env.DB.batch([
    env.DB.prepare(`UPDATE checklist_steps SET ${sets.join(", ")} WHERE id = ?${binds.length}`).bind(...binds),
    audit(env.DB, data.member.email, body.archived === true ? "archive" : "edit", "checklist_step", id, changes),
  ]);
  return json({ ok: true });
});
