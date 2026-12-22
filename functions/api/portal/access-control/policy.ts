import { ACTIONS, ORG_ROLES, SCOPES, defaultGrant, departmentSubject, effectiveGrant, normalizedDepartment, validGrant, type Grant, type OrgRole, type RuleRow } from "../../../../server/department-policy.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { PAGES, type Page, type PermissionRow, type AccessState, type PolicySnapshot, allowedPages, canGrantPolicy, canManagePolicyMember, canSeePolicyMember, effectiveFlags, isPage, loadPolicy, memberAccess, policyPosition, superAdmin, type Flags } from "../../../../server/portal-permissions.ts";
import type { Member, PortalContext } from "../../../../server/types.ts";

const pages = Object.keys(PAGES) as Page[];
const isRole=(value:unknown):value is OrgRole=>typeof value==="string" && (ORG_ROLES as readonly string[]).includes(value);
const idOf=(value:unknown) => typeof value==="number" && Number.isSafeInteger(value) && value>0 ? value : null;
const subjectTypes=["role","department","member"] as const;

export async function readPolicyContext(ctx:PortalContext) {
  const {env,data}=ctx;
  requireAdmin(data.member);
  const results=await env.DB.batch([
    env.DB.prepare("SELECT * FROM members ORDER BY active DESC,name"),
    env.DB.prepare("SELECT member_id,page,allowed FROM portal_page_permissions"),
    env.DB.prepare("SELECT feature,enabled FROM portal_feature_switches")
  ]);
  const policy=await loadPolicy(env);
  const members=results[0].results as Member[], permissions=results[1].results as PermissionRow[];
  const flags=effectiveFlags(env,results[2].results as {feature:string;enabled:number}[]);
  // Do not use a stale authority from a previous middleware snapshot.
  const actor=members.find(m=>m.id===data.member.id && m.email===data.member.email);
  if(!actor || !actor.active || actor.role!=="admin") throw new HttpError(403,"Only active portal admins can do that.");
  const access=memberAccess(env,actor,permissions,flags,policy);
  if(!access.pages.includes("access-control")) throw new HttpError(403,"You do not have access to this portal feature.");
  return {members,permissions,flags,policy,actor,access};
}
export type PolicyContext = Awaited<ReturnType<typeof readPolicyContext>>;
function assertManage(access:AccessState) {
  if(access.policyEnabled && !access.superAdmin && !access.grants["access-control"].actions.includes("manage")) throw new HttpError(403,"You need Manage access to change permissions.");
}
function rootOnly(access:AccessState) {
  if(!access.superAdmin) throw new HttpError(403,"Only the default super admin can change organizational templates or assignments.");
}
function auditStatement(ctx:PortalContext,actor:Member,action:string,detail:Record<string,unknown>,id:number|null=null) {
  return ctx.env.DB.prepare("INSERT INTO audit_log(actor_email,action,entity,entity_id,detail) VALUES(?1,?2,'portal_policy',?3,?4)").bind(actor.email,action,id,JSON.stringify(detail));
}
const parsedActions=(row:RuleRow): unknown[]=>{try { const a:unknown=JSON.parse(row.actions);return Array.isArray(a)?a:[]; }catch{return [];}};
export const onRequestGet=portal(async(ctx)=>{
  const {env}=ctx;
  const {members,permissions,flags,policy,actor,access}=await readPolicyContext(ctx);
  const visible=members.filter(m=>canSeePolicyMember(env,actor,access,m));
  const visibleIds=new Set(visible.map(m=>String(m.id)));
  const departments=[...new Map(visible.filter(m=>normalizedDepartment(m.department)).map(m=>[normalizedDepartment(m.department),m.department!.trim()])).values()].sort();
  const visibleDepartmentSubjects=new Set(visible.flatMap(m=>ORG_ROLES.map(role=>departmentSubject(m.department,role))));
  const rules=policy.rules.filter(r=>access.superAdmin || r.subject_type==="role" || (r.subject_type==="department" && visibleDepartmentSubjects.has(r.subject_key)) || (r.subject_type==="member" && visibleIds.has(r.subject_key)));
  // Limit non-root audit to the actor's own changes; no cross-department access history or private details.
  const result=access.superAdmin ? await env.DB.prepare("SELECT id,at AS created_at,actor_email,action,entity,entity_id,detail FROM audit_log WHERE entity='portal_policy' OR action IN ('feature_switch','page_permission') ORDER BY id DESC LIMIT 100").all() : await env.DB.prepare("SELECT id,at AS created_at,actor_email,action,entity,entity_id,detail FROM audit_log WHERE actor_email=?1 AND (entity='portal_policy' OR action IN ('feature_switch','page_permission')) ORDER BY id DESC LIMIT 100").bind(actor.email).all();
  const defaults=Object.fromEntries(ORG_ROLES.map(role=>[role,Object.fromEntries(pages.map(page=>[page,defaultGrant({...actor,role:role==="president"||role==="evp"?"admin":"officer",department:null},role,page)]))]));
  const preflight=access.superAdmin?members.filter(m=>m.active).map(m=>{
    const current=memberAccess(env,m,permissions,flags,{...policy,enabled:false});
    const enforced=memberAccess(env,m,permissions,flags,{...policy,enabled:true});
    return {id:m.id,name:m.name,position:enforced.position,lost:current.pages.filter(p=>!enforced.pages.includes(p)),retained:enforced.pages.length,scopeLimited:enforced.pages.filter(p=>enforced.grants[p].scope!=="all")};
  }):null;
  return json({preflight,enabled:policy.enabled,superAdmin:access.superAdmin,roles:ORG_ROLES,actions:ACTIONS,scopes:SCOPES,pages:PAGES,departments,defaults,
    members:visible.map(m=>{
      const target=memberAccess(env,m,permissions,flags,policy);
      return {id:m.id,name:m.name,email:m.email,role:m.role,active:!!m.active,superAdmin:target.superAdmin,department:m.department,title:m.title,position:target.position,
        assignedPosition:policy.positions.find(p=>p.member_id===m.id)?.position??null,grants:target.grants,
        editable:pages.filter(p=>canManagePolicyMember(env,actor,access,m,p) && allowedPages(env,m,[]).includes(p))};
    }),
    rules:rules.map(r=>({...r,actions:parsedActions(r)})),audit:result.results});
});

/** Consider a delegate's known future expirations, not just their rights at request time. */
function timeline(policy:PolicySnapshot, until:number=Infinity) {
  const now=Date.now();
  return [now,...new Set(policy.rules.map(r=>r.expires_at?Date.parse(r.expires_at):NaN).filter(t=>Number.isFinite(t)&&t>now&&t<until))];
}
export function canEnableLegacyPage(env:PortalContext["env"], state:PolicyContext,target:Member,page:Page) {
  if(state.access.superAdmin || !state.policy.enabled) return true;
  const permissions=state.permissions.filter(r=>r.member_id!==target.id || r.page!==page);
  for(const now of timeline(state.policy)) {
    const actorAccess=memberAccess(env,state.actor,state.permissions,state.flags,state.policy,now);
    const targetAccess=memberAccess(env,target,permissions,state.flags,state.policy,now);
    // Expiring restrictions cannot turn a legacy toggle into an unreviewed privilege escalation.
    if(targetAccess.grants[page].actions.length && !canGrantPolicy(env,state.actor,actorAccess,target,page,targetAccess.grants[page])) return false;
  }
  return true;
}
function expiresAt(value:unknown) {
  if(value===undefined||value===null||value==="") return null;
  if(typeof value!=="string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?Z$/.test(value)) throw new HttpError(400,"Choose a valid UTC expiration time.");
  const time=Date.parse(value);
  if(!Number.isFinite(time)||time<=Date.now()) throw new HttpError(400,"Expiration must be in the future.");
  return new Date(time).toISOString();
}
export const onRequestPatch=portal(async(ctx)=>{
  const {env,request}=ctx;
  const state=await readPolicyContext(ctx);
  const {actor,access,policy,members,permissions,flags}=state;
  assertManage(access);
  const body=await readJson(request);
  if(body.kind==="enabled") {
    rootOnly(access);
    if(typeof body.enabled!=="boolean") throw new HttpError(400,"Choose on or off.");
    await env.DB.batch([env.DB.prepare("UPDATE portal_policy_settings SET enabled=?1 WHERE id=1").bind(Number(body.enabled)),auditStatement(ctx,actor,"policy_enabled",{before:policy.enabled,enabled:body.enabled})]);
  } else if(body.kind==="position") {
    rootOnly(access);
    const target=members.find(m=>m.id===idOf(body.member_id));
    if(!target) throw new HttpError(404,"Member not found.");
    if(!target.active || superAdmin(env,target)) throw new HttpError(403,"You cannot change this member's position.");
    const next=body.position;
    if(next!==null && !isRole(next)) throw new HttpError(400,"Choose a valid position or inherit from the roster.");
    if(target.role!=="admin" && (next==="president"||next==="evp")) throw new HttpError(400,"President and EVP require an existing portal admin account.");
    const before=policy.positions.find(p=>p.member_id===target.id)?.position??null;
    const update=next===null ? env.DB.prepare("DELETE FROM portal_member_positions WHERE member_id=?1").bind(target.id) : env.DB.prepare("INSERT INTO portal_member_positions(member_id,position,updated_by) VALUES(?1,?2,?3) ON CONFLICT(member_id) DO UPDATE SET position=excluded.position,updated_by=excluded.updated_by,updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now')").bind(target.id,next,actor.email);
    await env.DB.batch([update,auditStatement(ctx,actor,"policy_position",{before,position:next},target.id)]);
  } else if(body.kind==="rule" || body.kind==="remove_rule") {
    const {subject_type,subject_key,page}=body;
    if(typeof subject_type!=="string" || !(subjectTypes as readonly string[]).includes(subject_type) || typeof subject_key!=="string" || !isPage(page)) throw new HttpError(400,"Choose a valid subject and page.");
    const target=subject_type==="member" ? members.find(m=>String(m.id)===subject_key) : undefined;
    if(subject_type==="role") { rootOnly(access); if(!isRole(subject_key)) throw new HttpError(400,"Unknown organizational role."); }
    else if(subject_type==="department") { rootOnly(access); if(!members.some(m=>ORG_ROLES.some(r=>departmentSubject(m.department,r)===subject_key))) throw new HttpError(400,"Unknown department or role."); }
    else {
      if(!target) throw new HttpError(404,"Member not found.");
      if(!canManagePolicyMember(env,actor,access,target,page)) throw new HttpError(403,"You cannot change this member's permissions.");
    }
    const before=policy.rules.find(r=>r.subject_type===subject_type && r.subject_key===subject_key && r.page===page);
    let next:RuleRow|null=null;
    if(body.kind==="rule") {
      const grant:unknown={actions:body.actions,scope:body.scope};
      if(!validGrant(grant)) throw new HttpError(400,"Choose valid actions and scope; any granted action requires View.");
      const expiry=expiresAt(body.expires_at);
      if(expiry && subject_type!=="member") throw new HttpError(400,"Only individual permissions can expire.");
      next={subject_type:subject_type as RuleRow["subject_type"],subject_key,page,actions:JSON.stringify(grant.actions),scope:grant.scope,expires_at:expiry};
      if(target && !access.superAdmin && !canGrantPolicy(env,actor,access,target,page,grant)) throw new HttpError(403,"You cannot grant actions or scope broader than your own.");
    }
    if(target && !access.superAdmin) {
      const prospective:PolicySnapshot={...policy,rules:[...policy.rules.filter(r=>r!==before),...(next?[next]:[])]};
      const until=next?.expires_at ? Date.parse(next.expires_at) : Infinity;
      for(const now of timeline(policy,until)) {
        const actorRights=memberAccess(env,actor,permissions,flags,policy,now);
        const proposed=effectiveGrant(target,policyPosition(target,prospective),page,prospective.rules,now);
        if(proposed.actions.length && !canGrantPolicy(env,actor,actorRights,target,page,proposed)) throw new HttpError(403,"The proposed permission exceeds your authority now or after an existing permission expires.");
      }
    }
    const change=next ? env.DB.prepare("INSERT INTO portal_policy_rules(subject_type,subject_key,page,actions,scope,expires_at,updated_by) VALUES(?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(subject_type,subject_key,page) DO UPDATE SET actions=excluded.actions,scope=excluded.scope,expires_at=excluded.expires_at,updated_by=excluded.updated_by,updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now')").bind(subject_type,subject_key,page,next.actions,next.scope,next.expires_at,actor.email) : env.DB.prepare("DELETE FROM portal_policy_rules WHERE subject_type=?1 AND subject_key=?2 AND page=?3").bind(subject_type,subject_key,page);
    const shape=(r:RuleRow|undefined|null)=>r?{actions:parsedActions(r),scope:r.scope,expires_at:r.expires_at}:null;
    await env.DB.batch([change,auditStatement(ctx,actor,next?"policy_rule":"policy_rule_removed",{subject_type,subject_key,page,before:shape(before),after:shape(next)},target?.id??null)]);
  } else throw new HttpError(400,"Unknown policy change.");
  return json({ok:true});
});
