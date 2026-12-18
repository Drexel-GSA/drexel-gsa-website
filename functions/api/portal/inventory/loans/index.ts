/** POST /api/portal/inventory/loans : { item_id, quantity?, due_on, plan_id?, purpose?, member_id? } checks equipment out. */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/http.ts";
import { available, isManager, MAX_LOAN_DAYS, type Item } from "../../../../../server/inventory.ts";
import { dayNum, today } from "../../../../../server/event-plans.ts";
import { notifyWhere } from "../../../../../server/notify.ts";
import { date, int, str } from "../../../../../server/validate.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  const m = data.member;
  const b = await readJson(request, 2_000);
  const itemId = int(b, "item_id", { min: 1, max: 1e9, required: true })!;
  const qty = int(b, "quantity", { min: 1, max: 1_000 }) ?? 1;
  const due = date(b, "due_on", true)!;
  const t = today();
  if (due < t) throw new HttpError(400, "The return date can't be in the past.");
  if (dayNum(due) - dayNum(t) > MAX_LOAN_DAYS) throw new HttpError(400, `Borrow for ${MAX_LOAN_DAYS} days at most.`);
  const memberId = int(b, "member_id", { min: 1, max: 1e9 }) ?? m.id;
  if (memberId !== m.id && !isManager(m)) throw new HttpError(403, "You can borrow for yourself. Student Life can check items out to others.");
  if (!(await env.DB.prepare("SELECT id FROM members WHERE id = ?1 AND active = 1").bind(memberId).first())) throw new HttpError(404, "That person isn't on the roster.");
  const item = await env.DB.prepare("SELECT id, name, kind, quantity, low_at, condition FROM inventory_items WHERE id = ?1").bind(itemId).first<Item & { name: string }>();
  if (!item) throw new HttpError(404, "Item not found.");
  if (item.kind !== "equipment") throw new HttpError(400, "Supplies are used, not borrowed. Log what you used instead.");
  const outQty = (await env.DB.prepare("SELECT COALESCE(SUM(quantity), 0) AS n FROM inventory_checkouts WHERE item_id = ?1 AND returned_at IS NULL").bind(itemId).first<{ n: number }>())?.n ?? 0;
  const free = available(item, outQty);
  if (qty > free) throw new HttpError(409, free ? `Only ${free} available right now.` : `${item.name} is all checked out${item.condition === "retired" ? " (retired)" : ""}.`);
  const r = await env.DB.prepare("INSERT INTO inventory_checkouts (item_id, quantity, member_id, plan_id, purpose, due_on, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) RETURNING id")
    .bind(itemId, qty, memberId, int(b, "plan_id", { min: 1, max: 1e9 }), str(b, "purpose", { max: 200 }), due, m.email).first<{ id: number }>();
  await env.DB.batch([
    audit(env.DB, m.email, "check_out", "inventory_item", itemId, { qty, due, memberId }),
    ...(memberId !== m.id ? [notifyWhere(env.DB, "id = ?1", [memberId], m.email, { kind: "inventory", title: `${item.name} checked out to you`, body: `Please return it by ${due}.`, section: "inventory" })] : []),
  ]);
  return json({ id: r!.id }, 201);
});
