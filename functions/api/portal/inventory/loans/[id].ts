/** PATCH /api/portal/inventory/loans/:id : { returned: true, note?, condition? } by the borrower, Student Life or an admin. */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import { isManager } from "../../../../../server/inventory.ts";
import { oneOf, str } from "../../../../../server/validate.ts";

export const onRequestPatch = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const m = data.member;
  const l = await env.DB.prepare("SELECT id, item_id, member_id, returned_at FROM inventory_checkouts WHERE id = ?1").bind(id).first<{ id: number; item_id: number; member_id: number; returned_at: string | null }>();
  if (!l) throw new HttpError(404, "Not found.");
  if (l.member_id !== m.id && !isManager(m)) throw new HttpError(403, "The borrower or Student Life marks it returned.");
  const b = await readJson(request, 1_000);
  if (b.returned !== true) throw new HttpError(400, "Nothing to change.");
  if (l.returned_at) return json({ ok: true });
  const condition = oneOf(b, "condition", ["good", "worn", "needs_repair"] as const);
  await env.DB.batch([
    env.DB.prepare("UPDATE inventory_checkouts SET returned_at = strftime('%Y-%m-%dT%H:%M:%SZ','now'), returned_by = ?1, return_note = ?2 WHERE id = ?3").bind(m.email, str(b, "note", { max: 300 }), id),
    ...(condition && condition !== "good" ? [env.DB.prepare("UPDATE inventory_items SET condition = ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?2").bind(condition, l.item_id)] : []),
    audit(env.DB, m.email, "return", "inventory_item", l.item_id, { loan: id, condition }),
  ]);
  return json({ ok: true });
});
