import { audit } from "../../../../../../server/advanced/guard.ts";
import { budgetFor, financeLevel } from "../../../../../../server/advanced/finance.ts";
import { json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { int } from "../../../../../../server/advanced/validate.ts";
import { lineFields } from "../../../../../../server/advanced/finance-forms.ts";

/** POST { budget_id, name, category?, quarter?, open_to_all?, attendance?, expected?, approved? (Finance), event_id?, notes? }: a planned line. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  const level = await financeLevel(env.DB, data.member, "record");
  const body = await readJson(request);
  const b = await budgetFor(env.DB, int(body, "budget_id", { min: 1, max: 1e9, required: true })!, data.member, level, "record");
  const f = await lineFields(env.DB, body, level === "manage", false);
  const cols = Object.keys(f);
  const row = await env.DB.prepare(`INSERT INTO fin_lines (budget_id, created_by, ${cols.join(", ")}) VALUES (?1, ?2, ${cols.map((_, i) => `?${i + 3}`).join(", ")}) RETURNING *`)
    .bind(b.id, data.member.email, ...Object.values(f))
    .first<{ id: number }>();
  await audit(env.DB, data.member.email, "create", "fin_line", row!.id, { budget: b.name }).run();
  return json({ line: row }, 201);
});
