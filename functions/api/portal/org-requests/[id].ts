/**
 * PATCH /api/portal/org-requests/:id : { status: "approved" | "declined" | "returned" | "canceled", note? }
 * Student Life and admins. Approving a lounge request books the lounge (no clashes); approving an equipment
 * request checks the items out under the approver's name until the end date. "returned" brings them back.
 * The org isn't emailed automatically: reply from the contact email shown.
 */
import { audit } from "../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../server/http.ts";
import { available, clashes, isManager, type Item, type OrgItem } from "../../../../server/inventory.ts";
import { oneOf, str } from "../../../../server/validate.ts";

type Req = { id: number; kind: "lounge" | "equipment"; org_name: string; starts_at: string; ends_at: string; items: string | null; status: string };

const easternDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(iso));

export const onRequestPatch = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const m = data.member;
  if (!isManager(m)) throw new HttpError(403, "Student Life and admins decide on org requests.");
  const r = await env.DB.prepare("SELECT id, kind, org_name, starts_at, ends_at, items, status FROM org_requests WHERE id = ?1").bind(id).first<Req>();
  if (!r) throw new HttpError(404, "Not found.");
  const b = await readJson(request, 1_000);
  const to = oneOf(b, "status", ["approved", "declined", "returned", "canceled"] as const, true)!;
  const note = str(b, "note", { max: 500 });
  const allowed: Record<string, string[]> = { new: ["approved", "declined"], approved: ["returned", "canceled"] };
  if (!(allowed[r.status] ?? []).includes(to) || (to === "returned" && r.kind !== "equipment")) throw new HttpError(409, `This request is ${r.status}; it can't be marked ${to}.`);

  const stmts = [];
  if (to === "approved" && r.kind === "lounge") {
    const busy = await env.DB.prepare("SELECT title, starts_at, ends_at FROM lounge_bookings WHERE canceled = 0 AND starts_at < ?2 AND ends_at > ?1").bind(r.starts_at, r.ends_at).all<{ title: string; starts_at: string; ends_at: string }>();
    if (clashes(r.starts_at, r.ends_at, busy.results).length) throw new HttpError(409, `The lounge is already booked then (${busy.results[0].title}). Decline, or ask them for another time.`);
    stmts.push(env.DB.prepare("INSERT INTO lounge_bookings (title, starts_at, ends_at, org_request_id, booked_by) VALUES (?1, ?2, ?3, ?4, ?5)").bind(r.org_name, r.starts_at, r.ends_at, id, m.email));
  }
  if (to === "approved" && r.kind === "equipment") {
    const items = (r.items ? JSON.parse(r.items) : []) as OrgItem[];
    for (const it of items) {
      const item = await env.DB.prepare("SELECT id, name, kind, quantity, low_at, condition FROM inventory_items WHERE id = ?1").bind(it.item_id).first<Item & { name: string }>();
      if (!item) throw new HttpError(409, "One of the requested items no longer exists.");
      const out = (await env.DB.prepare("SELECT COALESCE(SUM(quantity), 0) AS n FROM inventory_checkouts WHERE item_id = ?1 AND returned_at IS NULL").bind(it.item_id).first<{ n: number }>())?.n ?? 0;
      if (available(item, out) < it.qty) throw new HttpError(409, `Only ${available(item, out)} × ${item.name} free right now.`);
      stmts.push(env.DB.prepare("INSERT INTO inventory_checkouts (item_id, quantity, member_id, purpose, due_on, org_request_id, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
        .bind(it.item_id, it.qty, m.id, `Lent to ${r.org_name} (SR-${String(id).padStart(4, "0")})`, easternDay(r.ends_at), id, m.email));
    }
  }
  if (to === "returned" || (to === "canceled" && r.kind === "equipment")) {
    stmts.push(env.DB.prepare("UPDATE inventory_checkouts SET returned_at = strftime('%Y-%m-%dT%H:%M:%SZ','now'), returned_by = ?1 WHERE org_request_id = ?2 AND returned_at IS NULL").bind(m.email, id));
  }
  if (to === "canceled" && r.kind === "lounge") stmts.push(env.DB.prepare("UPDATE lounge_bookings SET canceled = 1 WHERE org_request_id = ?1").bind(id));
  stmts.push(
    env.DB.prepare("UPDATE org_requests SET status = ?1, decision_note = COALESCE(?2, decision_note), decided_by = ?3, decided_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?4").bind(to, note, m.email, id),
    audit(env.DB, m.email, `org_request_${to}`, "org_request", id),
  );
  await env.DB.batch(stmts);
  return json({ ok: true });
});
