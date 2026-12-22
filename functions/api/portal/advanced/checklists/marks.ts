import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { int, oneOf } from "../../../../../server/advanced/validate.ts";
import { appliesTo } from "../../../../../web/components/portal-advanced/checklist-rules.ts";

/**
 * PUT /api/portal/checklists/marks { member_id, step_id, state: "done" | "skipped" | null }
 * Admins tick, skip or clear any step. People may tick or clear their own steps that the portal can't check for itself.
 */
export const onRequestPut = portal(async ({ env, request, data }) => {
  const body = await readJson(request);
  const memberId = int(body, "member_id", { min: 1, max: 1e9, required: true })!;
  const stepId = int(body, "step_id", { min: 1, max: 1e9, required: true })!;
  const state = oneOf(body, "state", ["done", "skipped"] as const);
  const [member, step] = await Promise.all([
    env.DB.prepare("SELECT id, department, active FROM members WHERE id = ?1").bind(memberId).first<{ department: string | null; active: number }>(),
    env.DB.prepare("SELECT id, kind, departments, auto FROM checklist_steps WHERE id = ?1 AND archived = 0").bind(stepId).first<{ kind: string; departments: string | null; auto: string | null }>(),
  ]);
  if (!member || !step) throw new HttpError(404, "Not found.");
  if ((step.kind !== (member.active ? "joining" : "leaving") && !(member.active && step.kind === "leaving" && data.member.role === "admin")) || !appliesTo(step, member.department)) throw new HttpError(409, "That step isn't on this person's checklist.");
  if (data.member.role !== "admin" && (memberId !== data.member.id || step.auto || state === "skipped")) {
    throw new HttpError(403, "Only portal admins can change that step.");
  }
  await env.DB.batch([
    state
      ? env.DB.prepare(
          "INSERT INTO checklist_marks (member_id, step_id, state, marked_by) VALUES (?1, ?2, ?3, ?4) " +
            "ON CONFLICT (member_id, step_id) DO UPDATE SET state = excluded.state, marked_by = excluded.marked_by, marked_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')",
        ).bind(memberId, stepId, state, data.member.email)
      : env.DB.prepare("DELETE FROM checklist_marks WHERE member_id = ?1 AND step_id = ?2").bind(memberId, stepId),
    audit(env.DB, data.member.email, state ?? "clear", "checklist", memberId, { step_id: stepId }),
  ]);
  return json({ ok: true });
});
