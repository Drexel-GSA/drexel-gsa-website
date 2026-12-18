/**
 * PATCH /api/portal/inventory/items/:id
 *   Student Life/admins: { name?, category?, quantity?, unit?, low_at?, location?, condition?, notes? }
 *   Anyone, supplies only: { use: n, reason?, plan_id? } logs n used; managers can also { restock: n }.
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import { isManager, type Item } from "../../../../../server/inventory.ts";
import { notifyWhere } from "../../../../../server/notify.ts";
import { int, oneOf, str } from "../../../../../server/validate.ts";

type Row = Item & { name: string; category: string | null; unit: string | null; location: string | null; notes: string | null };

export const onRequestPatch = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const m = data.member;
  const item = await env.DB.prepare("SELECT * FROM inventory_items WHERE id = ?1").bind(id).first<Row>();
  if (!item) throw new HttpError(404, "Not found.");
  const b = await readJson(request, 3_000);

  const use = int(b, "use", { min: 1, max: 100_000 });
  const restock = int(b, "restock", { min: 1, max: 100_000 });
  if (use || restock) {
    if (item.kind !== "supply") throw new HttpError(400, "Only supplies are used up or restocked. Check equipment out instead.");
    if (restock && !isManager(m)) throw new HttpError(403, "Student Life restocks supplies.");
    const change = restock ?? -use!;
    if (item.quantity + change < 0) throw new HttpError(409, `Only ${item.quantity} ${item.unit ?? "left"}.`);
    const planId = int(b, "plan_id", { min: 1, max: 1e9 });
    const next = item.quantity + change;
    const nowLow = item.low_at != null && next <= item.low_at && item.quantity > item.low_at;
    await env.DB.batch([
      env.DB.prepare("UPDATE inventory_items SET quantity = ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?2").bind(next, id),
      env.DB.prepare("INSERT INTO inventory_moves (item_id, change, reason, plan_id, by_email) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id, change, str(b, "reason", { max: 200 }), planId, m.email),
      audit(env.DB, m.email, restock ? "restock" : "use", "inventory_item", id, { change }),
      ...(nowLow ? [notifyWhere(env.DB, "department = 'Student Life'", [], m.email, { kind: "inventory", title: `Low stock: ${item.name}`, body: `${next} ${item.unit ?? ""} left.`.trim(), section: "inventory" })] : []),
    ]);
    return json({ ok: true, quantity: next });
  }

  if (!isManager(m)) throw new HttpError(403, "Student Life and admins edit inventory items.");
  const next = {
    name: str(b, "name", { max: 120 }) ?? item.name,
    category: "category" in b ? str(b, "category", { max: 60 }) : item.category,
    quantity: int(b, "quantity", { min: 0, max: 100_000 }) ?? item.quantity,
    unit: "unit" in b ? str(b, "unit", { max: 30 }) : item.unit,
    low_at: "low_at" in b ? int(b, "low_at", { min: 0, max: 100_000 }) : item.low_at,
    location: "location" in b ? str(b, "location", { max: 150 }) : item.location,
    condition: oneOf(b, "condition", ["good", "worn", "needs_repair", "retired"] as const) ?? item.condition,
    notes: "notes" in b ? str(b, "notes", { max: 1000 }) : item.notes,
  };
  await env.DB.batch([
    env.DB.prepare("UPDATE inventory_items SET name = ?1, category = ?2, quantity = ?3, unit = ?4, low_at = ?5, location = ?6, condition = ?7, notes = ?8, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?9")
      .bind(next.name, next.category, next.quantity, next.unit, next.low_at, next.location, next.condition, next.notes, id),
    ...(next.quantity !== item.quantity ? [env.DB.prepare("INSERT INTO inventory_moves (item_id, change, reason, by_email) VALUES (?1, ?2, 'count corrected', ?3)").bind(id, next.quantity - item.quantity, m.email)] : []),
    audit(env.DB, m.email, "update", "inventory_item", id),
  ]);
  return json({ ok: true });
});
