import { audit } from "../../../../../server/advanced/guard.ts";
import { json, portal } from "../../../../../server/advanced/http.ts";
import { getState, setState } from "../../../../../server/advanced/notion-calendar.ts";
import { docsSetup, syncDocs } from "../../../../../server/advanced/notion-docs.ts";

import { withNotionLock } from "../../../../../server/advanced/notion-lock.ts";

const EVERY_MS = 2 * 60_000;

/** POST /api/portal/library/sync : read new and changed documents from Notion. Anyone, at most every two minutes; admins any time with ?now=1. */
export const onRequestPost = portal(async ({ env, data, request }) => {
  if (!docsSetup(env)) return json({ connected: false, ran: false });
  const admin = data.member.role === "admin" && new URL(request.url).searchParams.get("now") === "1";
  const started = await getState(env.DB, "docs_started");
  if (!admin && started && Date.now() - Date.parse(started) < EVERY_MS) return json({ connected: true, ran: false });
  await setState(env.DB, "docs_started", new Date().toISOString());
  try {
    const result = await withNotionLock(env.DB,"docs",()=>syncDocs(env, env.DB));
    if(!result) return json({connected:true,ran:false,error:"Another document synchronization is running or requires operator review."},409);
    if (admin) await audit(env.DB, data.member.email, "sync", "notion_docs", null, result as unknown as Record<string, unknown>).run();
    return json({ connected: true, ran: true, result });
  } catch (e) {
    return json({ connected: true, ran: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }
});
