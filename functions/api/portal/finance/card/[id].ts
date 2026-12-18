/**
 * PATCH /api/portal/finance/card/:id : { returned: true } (Finance/admins) or { canceled: true } (the booker before pick-up, or Finance).
 */
import { audit } from "../../../../../server/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/http.ts";
import { isFinance, lateFee, money } from "../../../../../server/finance.ts";
import { notifyWhere } from "../../../../../server/notify.ts";

export const onRequestPatch = portal(async (ctx) => {
  const id = idParam(ctx);
  const { env, request, data } = ctx;
  const m = data.member;
  const b = await env.DB.prepare("SELECT id, member_id, starts_at, due_at, returned_at, canceled FROM card_bookings WHERE id = ?1").bind(id).first<{ id: number; member_id: number; starts_at: string; due_at: string; returned_at: string | null; canceled: number }>();
  if (!b || b.canceled) throw new HttpError(404, "Not found.");
  const body = await readJson(request, 500);
  if (body.returned === true) {
    if (!isFinance(m)) throw new HttpError(403, "Finance confirms the card is back.");
    if (b.returned_at) return json({ ok: true });
    const now = new Date().toISOString();
    const fee = lateFee(b.due_at, now);
    await env.DB.batch([
      env.DB.prepare("UPDATE card_bookings SET returned_at = ?1, returned_by = ?2 WHERE id = ?3").bind(now, m.email, id),
      audit(env.DB, m.email, "card_returned", "card_booking", id, { late_days: fee.days }),
      ...(fee.days ? [notifyWhere(env.DB, "id = ?1", [b.member_id], m.email, { kind: "card", title: "SORC card returned late", body: `${fee.days} day${fee.days === 1 ? "" : "s"} late: ${money(fee.cents)} late fee.`, section: "finance" })] : []),
    ]);
    return json({ ok: true, late: fee });
  }
  if (body.canceled === true) {
    const mine = b.member_id === m.id && Date.parse(b.starts_at) > Date.now();
    if (!mine && !isFinance(m)) throw new HttpError(403, "You can cancel your own booking before pick-up.");
    await env.DB.batch([env.DB.prepare("UPDATE card_bookings SET canceled = 1 WHERE id = ?1").bind(id), audit(env.DB, m.email, "card_canceled", "card_booking", id)]);
    return json({ ok: true });
  }
  throw new HttpError(400, "Nothing to change.");
});
