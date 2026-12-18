/**
 * GET /api/space-requests/options : what the public form needs. Equipment names and counts (no locations or notes),
 * and the lounge's busy times for the next 90 days (times only, no titles or names).
 */
import { errorResponse, json } from "../../../server/http.ts";
import type { Context, Env } from "../../../server/types.ts";

export async function onRequestGet({ env }: Context<Env>): Promise<Response> {
  try {
    if (!env.DB) return json({ items: [], busy: [] });
    const [items, busy] = await Promise.all([
      env.DB.prepare("SELECT id, name, category, quantity FROM inventory_items WHERE kind = 'equipment' AND condition <> 'retired' ORDER BY category, name").all(),
      env.DB.prepare("SELECT starts_at, ends_at FROM lounge_bookings WHERE canceled = 0 AND ends_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now') AND starts_at <= strftime('%Y-%m-%dT%H:%M:%SZ','now','+90 days') ORDER BY starts_at").all(),
    ]);
    return new Response(JSON.stringify({ items: items.results, busy: busy.results }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } });
  } catch (err) {
    return errorResponse(err);
  }
}
