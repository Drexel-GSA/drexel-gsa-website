import { PAGES } from "../../../server/portal-permissions.ts";
import { json, portal, requireAdmin } from "../../../server/http.ts";

/** GET /api/portal/audit?before=<id> (admin): the 100 most recent changes, then older pages. */
export const onRequestGet = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const before = Number(new URL(request.url).searchParams.get("before"));
  const { results } = await env.DB.prepare(
    "SELECT * FROM audit_log WHERE (?1 = 0 OR id < ?1) ORDER BY id DESC LIMIT 100",
  )
    .bind(Number.isInteger(before) && before > 0 ? before : 0)
    .all();
  const pages:string[]=data.access?.pages??[];
  const root=data.access?.superAdmin;
  // Audit rows can contain cross-module details. Restricted admins get only metadata
  // for entries of allowed modules; ambiguous rows (shared legacy/advanced entity) are omitted.
  const entries=root||Object.keys(PAGES).every(p=>pages.includes(p as keyof typeof PAGES))?results:results.filter(row=>{
    const e=String(row.entity);
    if(e==="portal_feature"||row.action==="page_permission")return pages.includes("access-control");
    const map:Record<string,string>={purchase:"finance",card_booking:"finance",budget:"finance",org_request:"inventory",inventory_item:"inventory",inventory_checkout:"inventory",lounge_booking:"inventory",request:"requests",report:"reports",event_plan:"plans",setting:"plans",event_task:"calendar",event_lead:"calendar",member:"team",profile:"team",photo:"team",resume:"team",access_grant:"team",award:"advanced-awards",award_program:"advanced-awards",award_year:"advanced-awards",motion:"advanced-motions",library_doc:"advanced-library",notion_docs:"advanced-library",notion_calendar:"advanced-calendar",advisor:"advanced-advisors"};
    const p=e.startsWith("fin_")?"advanced-finance":e.startsWith("site:")||e==="site_profile"?"website":map[e];
    return p && pages.includes(p) || (e==="deadline" && pages.includes("calendar") && pages.includes("advanced-calendar")) || (e.startsWith("training")&&pages.includes("training")&&pages.includes("advanced-training")) || (e.startsWith("checklist")&&pages.includes("manage")&&pages.includes("advanced-checklists"));
  }).map(row=>({...row,detail:null}));
  return json({ entries });
});

