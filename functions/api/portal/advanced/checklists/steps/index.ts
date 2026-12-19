import { audit } from "../../../../../../server/advanced/guard.ts";
import { readAuto } from "../../../../../../server/advanced/checklists.ts";
import { json, portal, readJson, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { oneOf, str } from "../../../../../../server/advanced/validate.ts";

/** POST /api/portal/checklists/steps (admin): adds a step to the joining or leaving checklist. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request);
  const kind = oneOf(body, "kind", ["joining", "leaving"] as const, true)!;
  const values = [
    kind,
    str(body, "title", { max: 150, required: true }),
    str(body, "detail", { max: 500 }),
    str(body, "owner", { max: 80 }),
    str(body, "departments", { max: 300 }),
    readAuto(body),
  ];
  const [created] = await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO checklist_steps (kind, title, detail, owner, departments, auto, sort) VALUES (?1, ?2, ?3, ?4, ?5, ?6, " +
        "(SELECT COALESCE(MAX(sort), 0) + 10 FROM checklist_steps WHERE kind = ?1)) RETURNING id",
    ).bind(...values),
    audit(env.DB, data.member.email, "create", "checklist_step", null, { kind, title: values[1] }),
  ]);
  return json({ id: (created.results[0] as { id: number }).id }, 201);
});
