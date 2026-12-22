import { audit } from "../../../../../server/advanced/guard.ts";
import { json, portal } from "../../../../../server/advanced/http.ts";
import { calendarSetup, getState, setState, syncCalendar, type SyncResult } from "../../../../../server/advanced/notion-calendar.ts";

import { withNotionLock } from "../../../../../server/advanced/notion-lock.ts";

const EVERY_MS = 2 * 60_000;

/** GET /api/portal/calendar/notion : whether the Notion calendar is linked, and how the last sync went. */
export const onRequestGet = portal(async ({ env, data }) => {
  const [last, error] = await Promise.all([getState(env.DB, "calendar_last"), getState(env.DB, "calendar_error")]);
  return json({ connected: Boolean(calendarSetup(env)), last: last ? (JSON.parse(last) as SyncResult) : null, error: data.member.role === "admin" ? error : null });
});

/**
 * POST /api/portal/calendar/notion : bring in changes from Notion and send the portal's.
 * Anyone opening the calendar can start one, at most every two minutes; admins can sync any time.
 */
export const onRequestPost = portal(async ({ env, data, request }) => {
  if (!calendarSetup(env)) return json({ connected: false, ran: false });
  const admin = data.member.role === "admin" && new URL(request.url).searchParams.get("now") === "1";
  const started = await getState(env.DB, "calendar_started");
  if (!admin && started && Date.now() - Date.parse(started) < EVERY_MS) return json({ connected: true, ran: false });
  await setState(env.DB, "calendar_started", new Date().toISOString());
  try {
    const result = await withNotionLock(env.DB,"calendar",()=>syncCalendar(env, env.DB));
    if(!result) return json({connected:true,ran:false,error:"Another calendar synchronization is running or requires operator review."},409);
    await Promise.all([setState(env.DB, "calendar_last", JSON.stringify(result)), setState(env.DB, "calendar_error", null)]);
    if (admin) await audit(env.DB, data.member.email, "sync", "notion_calendar", null, result as unknown as Record<string, unknown>).run();
    return json({ connected: true, ran: true, result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await setState(env.DB, "calendar_error", `${new Date().toISOString()} ${message}`);
    return json({ connected: true, ran: false, error: message }, 502);
  }
});
