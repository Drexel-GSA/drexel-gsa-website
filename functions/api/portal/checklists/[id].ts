import { requireChecklistScope, pageScope } from "../../../../server/action-guard.ts";
/**
 * GET  /api/portal/checklists/:memberId?kind=onboard|handover : steps and which are done.
 * POST /api/portal/checklists/:memberId : { kind, key, done, note? } ticks a step.
 * People tick their own steps; access steps ("admin") only admins can tick.
 */
import { CHECKLISTS } from "../../../../server/checklists.ts";
import { audit } from "../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../server/http.ts";
import { str } from "../../../../server/validate.ts";

const kindOf = (v: unknown) => {
  if (v !== "onboard" && v !== "handover") throw new HttpError(400, "Kind must be onboard or handover.");
  return v;
};

export const onRequestGet = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, data, request } = ctx;
  await requireChecklistScope(env.DB,data,"view",id);
  if (data.member.role !== "admin" && data.member.id !== id) throw new HttpError(403, "You can only see your own checklist.");
  const kind = kindOf(new URL(request.url).searchParams.get("kind") ?? "onboard");
  const person = await env.DB.prepare("SELECT id, name, department FROM members WHERE id = ?1").bind(id).first();
  if (!person) throw new HttpError(404, "Not found.");
  const { results } = await env.DB.prepare("SELECT item_key, done_at, done_by, note FROM checklist_items WHERE member_id = ?1 AND kind = ?2").bind(id, kind).all<{ item_key: string; done_at: string | null; done_by: string | null; note: string | null }>();
  const state = new Map(results.map((r) => [r.item_key, r]));
  return json({ person, kind, steps: CHECKLISTS[kind].map((s) => ({ ...s, done_at: state.get(s.key)?.done_at ?? null, done_by: state.get(s.key)?.done_by ?? null, note: state.get(s.key)?.note ?? null })) });
});

export const onRequestPost = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, data, request } = ctx;
  await requireChecklistScope(env.DB,data,"edit",id);
  const body = await readJson(request, 2_000);
  const kind = kindOf(body.kind);
  const step = CHECKLISTS[kind].find((s) => s.key === body.key);
  if (!step) throw new HttpError(400, "No such step.");
  const admin = data.member.role === "admin";
  if (step.by === "admin" && pageScope(data,"manage","manage") !== "all") throw new HttpError(403,"Only full-scope managers can mark administrative access steps.");
  if (!admin && (data.member.id !== id || step.by === "admin")) throw new HttpError(403, step.by === "admin" ? "An admin ticks this one after giving or removing the access." : "You can only tick your own steps.");
  const done = body.done === true;
  const note = str(body, "note", { max: 300 });
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO checklist_items (member_id, kind, item_key, done_at, done_by, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(member_id, kind, item_key) DO UPDATE SET done_at = ?4, done_by = ?5, note = COALESCE(?6, note)`,
    ).bind(id, kind, step.key, done ? new Date().toISOString() : null, done ? data.member.email : null, note),
    audit(env.DB, data.member.email, done ? "check" : "uncheck", `checklist:${kind}`, id, { step: step.key }),
  ]);
  return json({ ok: true });
});
