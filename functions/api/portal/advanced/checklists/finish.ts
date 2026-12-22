import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { loadChecklists } from "../../../../../server/advanced/checklists.ts";
import { int } from "../../../../../server/advanced/validate.ts";

/** POST /api/portal/checklists/finish { member_id } (admin): ticks every open step, for people who were set up before the portal. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const memberId = int(await readJson(request), "member_id", { min: 1, max: 1e9, required: true })!;
  const [person] = await loadChecklists(env.DB, memberId);
  if (!person) throw new HttpError(404, "Not found.");
  if (person.kind !== "joining") throw new HttpError(409, "Leaving steps must be reviewed individually; access revocation cannot be bulk marked.");
  const open = person.items.filter((i) => i.state === "open");
  if (!open.length) return json({ marked: 0 });
  await env.DB.batch([
    ...open.map((i) =>
      env.DB.prepare("INSERT INTO checklist_marks (member_id, step_id, state, marked_by) VALUES (?1, ?2, 'done', ?3) ON CONFLICT (member_id, step_id) DO NOTHING").bind(memberId, i.id, data.member.email),
    ),
    audit(env.DB, data.member.email, "finish", "checklist", memberId, { kind: person.kind, steps: open.map((i) => i.id) }),
  ]);
  return json({ marked: open.length });
});
