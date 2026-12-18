/** POST /api/portal/inventory/items (Student Life, admins): { name, kind, category?, quantity, unit?, low_at?, location?, notes? } */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { isManager } from "../../../../../server/inventory.ts";
import { int, oneOf, str } from "../../../../../server/validate.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  if (!isManager(data.member)) throw new HttpError(403, "Student Life and admins manage the inventory.");
  const b = await readJson(request, 3_000);
  const kind = oneOf(b, "kind", ["equipment", "supply"] as const, true)!;
  const r = await env.DB.prepare(
    "INSERT INTO inventory_items (name, kind, category, quantity, unit, low_at, location, notes, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING id",
  ).bind(str(b, "name", { max: 120, required: true }), kind, str(b, "category", { max: 60 }), int(b, "quantity", { min: 0, max: 100_000, required: true }), str(b, "unit", { max: 30 }), kind === "supply" ? int(b, "low_at", { min: 0, max: 100_000 }) : null, str(b, "location", { max: 150 }), str(b, "notes", { max: 1000 }), data.member.email).first<{ id: number }>();
  await audit(env.DB, data.member.email, "create", "inventory_item", r!.id).run();
  return json({ id: r!.id }, 201);
});
