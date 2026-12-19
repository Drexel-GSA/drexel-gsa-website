import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { allowedPages, canDelegate, effectiveFlags, FEATURES, isFeature, isPage, lockedFeature, PAGES, superAdmin, type PermissionRow } from "../../../../server/portal-permissions.ts";
import type { Member } from "../../../../server/types.ts";

export const onRequestGet = portal(async ({env,data})=>{
  requireAdmin(data.member);
  const [members, permissions, features] = await env.DB.batch([
    env.DB.prepare("SELECT id,email,name,role,active FROM members ORDER BY active DESC,name"),
    env.DB.prepare("SELECT member_id,page,allowed FROM portal_page_permissions"),
    env.DB.prepare("SELECT feature,enabled FROM portal_feature_switches")
  ]);
  const rows=permissions.results as PermissionRow[];
  return json({
    superAdmin:superAdmin(env,data.member), pages:PAGES, features:FEATURES,
    flags:effectiveFlags(env,features.results as {feature:string;enabled:number}[]),
    members:(members.results as Member[]).map(m=>({id:m.id,email:m.email,name:m.name,role:m.role,active:!!m.active,
      superAdmin:superAdmin(env,m),pages:allowedPages(env,m,rows),
      editable:Object.keys(PAGES).filter(p=>isPage(p)&&canDelegate(env,data.member,data.access?.pages??[],m,p)),
      denied:rows.filter(r=>r.member_id===m.id&&!r.allowed).map(r=>r.page)
    }))
  });
});
export const onRequestPatch = portal(async ({env,data,request})=>{
  requireAdmin(data.member);
  const body=await readJson(request);
  if (typeof body.enabled!=="boolean") throw new HttpError(400,"Choose on or off.");
  const enabled=body.enabled;
  if (body.kind==="feature") {
    if (!superAdmin(env,data.member)) throw new HttpError(403,"Only the default super admin can change global switches.");
    if (!isFeature(body.feature)) throw new HttpError(400,"Unknown feature.");
    if (enabled && lockedFeature(body.feature)) throw new HttpError(403,"Locked by privacy policy.");
    await env.DB.batch([
      env.DB.prepare("INSERT INTO portal_feature_switches(feature,enabled) VALUES(?1,?2) ON CONFLICT(feature) DO UPDATE SET enabled=excluded.enabled").bind(body.feature,Number(enabled)),
      env.DB.prepare("INSERT INTO audit_log(actor_email,action,entity,detail) VALUES(?1,'feature_switch','portal_feature',?2)").bind(data.member.email,JSON.stringify({feature:body.feature,enabled}))
    ]);
  } else if (body.kind==="page") {
    if (!isPage(body.page) || !Number.isSafeInteger(body.member_id) || Number(body.member_id)<1) throw new HttpError(400,"Choose a valid member and page.");
    const target=await env.DB.prepare("SELECT * FROM members WHERE id=?1").bind(body.member_id).first<Member>();
    if (!target) throw new HttpError(404,"Member not found.");
    if (!canDelegate(env,data.member,data.access?.pages??[],target,body.page)) throw new HttpError(403,"You cannot change this member's access to that page.");
    await env.DB.batch([
      env.DB.prepare("INSERT INTO portal_page_permissions(member_id,page,allowed) VALUES(?1,?2,?3) ON CONFLICT(member_id,page) DO UPDATE SET allowed=excluded.allowed").bind(target.id,body.page,Number(enabled)),
      audit(env.DB,data.member.email,"page_permission","member",target.id,{page:body.page,enabled})
    ]);
  } else throw new HttpError(400,"Unknown access change.");
  return json({ok:true});
});
