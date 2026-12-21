import { pageScope } from "../../../../server/action-guard.ts";
/**
 * GET  /api/portal/notifications : my latest notifications, the unread count, and (for publishers) drafts waiting.
 * POST /api/portal/notifications : { ids?: number[] } marks those (or all) as read.
 */
import { json, portal, readJson } from "../../../../server/http.ts";
import { prune } from "../../../../server/notify.ts";
import { isManager } from "../../../../server/inventory.ts";
import { canPublish } from "../../../../server/sanity.ts";

export const onRequestGet = portal(async ({ env, data, waitUntil }) => {
  const scoped = data.access?.policyEnabled && !data.access.superAdmin;
  // Stored notifications have no record provenance, so suppress scoped sections rather than leak another department's content.
  const allowed=(data.access?.pages??[]).filter(p=>!scoped||pageScope(data,p)==="all");
  const placeholders=allowed.map((_,i)=>'?'+(i+2)).join(",")||"NULL";
  const filter=` AND (${scoped?"":"section IS NULL OR "}section IN (${placeholders}))`;
  const [list, unread] = await env.DB.batch([
    env.DB.prepare("SELECT id, kind, title, body, section, created_at, read_at FROM notifications WHERE member_id = ?1"+filter+" ORDER BY id DESC LIMIT 40").bind(data.member.id,...allowed),
    env.DB.prepare("SELECT count(*) AS n FROM notifications WHERE member_id = ?1 AND read_at IS NULL"+filter).bind(data.member.id,...allowed),
  ]);
  let waiting: unknown[] = [];
  if (allowed.includes("website") && canPublish(data.member)) {
    const admin = data.member.role === "admin";
    const r = await env.DB.prepare(
      `SELECT r.id, r.doc_id, r.doc_type AS section, r.title, r.requested_at, m.name AS requested_by FROM site_reviews r LEFT JOIN members m ON lower(m.email) = lower(r.requested_by)
        WHERE r.resolved_at IS NULL ${admin ? "" : "AND r.doc_type NOT IN ('boardTerm','governingDocument','siteSettings')"} ORDER BY r.requested_at LIMIT 20`,
    ).all();
    waiting = r.results;
  }
  // Exact counts (not the first 200 rows), with the same view scope as the inbox routes.
  const requestCounts: {cosponsor?:number;feedback?:number;lounge?:number;equipment?:number;returns?:number} = {};
  if (allowed.includes("requests")) {
    const r=await env.DB.prepare("SELECT kind,COUNT(*) AS n FROM requests WHERE status IN ('new','triage') GROUP BY kind").all<{kind:"cosponsor"|"feedback";n:number}>();
    requestCounts.cosponsor=0;requestCounts.feedback=0;
    for(const row of r.results) requestCounts[row.kind]=row.n;
  }
  if (allowed.includes("inventory") && isManager(data.member)) {
    const r=await env.DB.prepare("SELECT kind,status,COUNT(*) AS n FROM org_requests WHERE status='new' OR (kind='equipment' AND status='approved') GROUP BY kind,status").all<{kind:"lounge"|"equipment";status:string;n:number}>();
    requestCounts.lounge=0;requestCounts.equipment=0;requestCounts.returns=0;
    for(const row of r.results) if(row.status==="approved") requestCounts.returns=row.n; else requestCounts[row.kind]=row.n;
  }
  if (Math.random() < 0.05) waitUntil?.(prune(env.DB).run());
  return json({ notifications: list.results, unread: (unread.results[0] as { n: number }).n, waiting, requestCounts });
});

export const onRequestPost = portal(async ({ env, request, data }) => {
  const body = await readJson(request, 4_000);
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is number => Number.isInteger(x)).slice(0, 100) : null;
  if (ids?.length) {
    await env.DB.prepare(`UPDATE notifications SET read_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE member_id = ?1 AND read_at IS NULL AND id IN (${ids.map((_, i) => `?${i + 2}`).join(",")})`).bind(data.member.id, ...ids).run();
  } else {
    await env.DB.prepare("UPDATE notifications SET read_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE member_id = ?1 AND read_at IS NULL").bind(data.member.id).run();
  }
  return json({ ok: true });
});
