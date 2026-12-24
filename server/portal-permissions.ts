import { bootstrapAdmins } from "./auth.ts";
import { HttpError } from "./http.ts";
import type { Env, Member } from "./types.ts";
import { ACTIONS, effectiveGrant, inferOrgRole, normalizedDepartment, grantWithin, type Grant, type OrgRole, type RuleRow } from "./department-policy.ts";

export const PAGES = {
  calendar:"Calendar", plans:"Event plans", finance:"Finance", inventory:"Inventory", resources:"Resources",
  departments:"Departments", team:"Team", training:"Training", website:"Website", emails:"Emails",
  manage:"Manage / audit", requests:"Requests", reports:"Monthly reports", "access-control":"Access control",
  advanced:"Additional module availability", "advanced-finance":"Finance · fiscal years and spending", "advanced-calendar":"Calendar · planning",
  "advanced-calendar-control":"Calendar · permissions", "advanced-checklists":"Manage · joining and leaving", "advanced-departments":"Departments · handbook",
  "advanced-training":"Training · lessons and builder", "advanced-library":"Documents", "advanced-motions":"Votes",
  "advanced-advisors":"Manage · advisors", "advanced-office":"Manage · office access", "advanced-tools":"Access control · tool permissions",
  "advanced-invites":"Team · invitations", "advanced-awards":"Departments · Academic Affairs awards",
} as const;
export type Page = keyof typeof PAGES;
export const FEATURES = {
  EVENT_SWARM_ENABLED:"Event planning · shared-context workflow", EVENT_SWARM_AI_ENABLED:"Event planning · specialist AI agents",
  ADVANCED_PORTAL_ENABLED:"Additional portal modules", ADVANCED_NOTION_ENABLED:"Notion calendar and document sync",
  ADVANCED_AWARDS_ENABLED:"Awards", ADVANCED_APPLICATIONS_ENABLED:"Applications", ADVANCED_RECEIPTS_ENABLED:"Receipts",
} as const;
export type Feature = keyof typeof FEATURES;
export type Flags = Record<Feature, boolean>;
export type PermissionRow = { member_id:number; page:string; allowed:number };
export type AccessState = {
  superAdmin:boolean; pages:Page[]; flags:Flags;
  policyEnabled:boolean; position:OrgRole|"super_admin"; grants:Record<Page,Grant>;
};
export type PositionRow = { member_id:number; position:OrgRole };
export type PolicySnapshot = { enabled:boolean; positions:PositionRow[]; rules:RuleRow[] };
export const emptyGrant = ():Grant => ({actions:[],scope:"none"});
export const lockedFeature = (key: Feature) => key === "ADVANCED_APPLICATIONS_ENABLED" || key === "ADVANCED_RECEIPTS_ENABLED";
export const isPage = (s: unknown): s is Page => typeof s === "string" && Object.hasOwn(PAGES,s);
export const isFeature = (s: unknown): s is Feature => typeof s === "string" && Object.hasOwn(FEATURES,s);
export const superAdmin = (env: Env, member: Pick<Member,"email"|"role"|"active">) =>
  !!member.active && member.role === "admin" && bootstrapAdmins(env).includes(member.email.toLowerCase());
/** The additional modules officers may use (each still needs a grant). Every other module stays admin-only. */
export const OFFICER_MODULES = ["advanced", "advanced-finance", "advanced-motions", "advanced-calendar"] as const;
const eligible = (m: Pick<Member,"role">, p: Page) => m.role === "admin" || ((OFFICER_MODULES as readonly string[]).includes(p)) || !(p.startsWith("advanced") || ["manage","access-control"].includes(p));
export function allowedPages(env: Env, member: Member, rows: PermissionRow[]): Page[] {
  if (!member.active) return [];
  const root = superAdmin(env, member);
  const denied = new Set(rows.filter(r=>r.member_id===member.id && !r.allowed).map(r=>r.page));
  const pages = (Object.keys(PAGES) as Page[]).filter(p=>eligible(member,p) && (root || !denied.has(p)));
  return pages.filter(p=>!p.startsWith("advanced-") || pages.includes("advanced"));
}
export function effectiveFlags(env: Env, rows: { feature:string; enabled:number }[] = []): Flags {
  const overrides = new Map(rows.map(r=>[r.feature,r.enabled===1]));
  return Object.fromEntries((Object.keys(FEATURES) as Feature[]).map(key=>[key,!lockedFeature(key) && (overrides.get(key) ?? env[key]==="true")])) as Flags;
}
/** Migration 0019 is required; missing policy data fails closed rather than silently falling back. */
export async function loadPolicy(env:Env & {DB:NonNullable<Env["DB"]>}, memberId?:number):Promise<PolicySnapshot> {
  const [settings, positions, rules] = await env.DB.batch([
    env.DB.prepare("SELECT enabled FROM portal_policy_settings WHERE id=1"),
    memberId===undefined ? env.DB.prepare("SELECT member_id,position FROM portal_member_positions") : env.DB.prepare("SELECT member_id,position FROM portal_member_positions WHERE member_id=?1").bind(memberId),
    memberId===undefined ? env.DB.prepare("SELECT * FROM portal_policy_rules") : env.DB.prepare("SELECT * FROM portal_policy_rules WHERE subject_type <> 'member' OR subject_key=?1").bind(String(memberId)),
  ]);
  const row=settings.results[0] as {enabled:number}|undefined;
  if (!row || (row.enabled!==0 && row.enabled!==1)) throw new HttpError(503,"Portal policy settings are unavailable. Apply migration 0019.");
  return {enabled:row.enabled===1,positions:positions.results as PositionRow[],rules:rules.results as RuleRow[]};
}
export function policyPosition(member:Member, snapshot:PolicySnapshot):OrgRole {
  const assigned=snapshot.positions.find(p=>p.member_id===member.id)?.position;
  // Never let an organizational position imply the separately managed admin role.
  return assigned && (member.role==="admin" || (assigned!=="president" && assigned!=="evp")) ? assigned : inferOrgRole(member);
}
export function memberAccess(env:Env, member:Member, permissions:PermissionRow[], flags:Flags, snapshot:PolicySnapshot, now=Date.now()):AccessState {
  const root=superAdmin(env,member), position=policyPosition(member,snapshot), legacy=allowedPages(env,member,permissions);
  const grants=Object.fromEntries((Object.keys(PAGES) as Page[]).map(page=>[page,!legacy.includes(page)?emptyGrant():root?{actions:[...ACTIONS],scope:"all"}:effectiveGrant(member,position,page,snapshot.rules,now)])) as Record<Page,Grant>;
  if (!grants.advanced.actions.includes("view")) for(const page of Object.keys(PAGES) as Page[]) if(page.startsWith("advanced-")) grants[page]=emptyGrant();
  const policyEnabled=snapshot.enabled || position==="advisor";
  const pages=policyEnabled ? legacy.filter(p=>grants[p].actions.includes("view")) : legacy;
  return {superAdmin:root,pages,flags,policyEnabled,position:root?"super_admin":position,grants};
}
export async function loadAccess(env: Env & { DB: NonNullable<Env["DB"]> }, member: Member): Promise<AccessState> {
  const data = await env.DB.batch([
    env.DB.prepare("SELECT member_id,page,allowed FROM portal_page_permissions WHERE member_id = ?1").bind(member.id),
    env.DB.prepare("SELECT feature,enabled FROM portal_feature_switches"),
  ]);
  const policy=await loadPolicy(env,member.id);
  const [permissions,features]=data;
  return memberAccess(env,member,permissions.results as PermissionRow[],effectiveFlags(env,features.results as {feature:string;enabled:number}[]),policy);
}
/** A delegated administrator's list and mutations cannot cross their access-control scope. */
export function canSeePolicyMember(env:Env, actor:Member, access:AccessState, target:Member) {
  if (!actor.active || actor.role!=="admin" || !access.pages.includes("access-control")) return false;
  if(superAdmin(env,actor)||!access.policyEnabled) return true;
  if(actor.id===target.id) return true;
  const grant=access.grants["access-control"], actorDepartment=normalizedDepartment(actor.department);
  return grant.actions.includes("view") && (grant.scope==="all" || (grant.scope==="department" && !!actorDepartment && actorDepartment===normalizedDepartment(target.department)));
}
/** A delegate must hold both management of access-control and sufficient target-page rights. */
export function canManagePolicyMember(env:Env,actor:Member,access:AccessState,target:Member,page:Page) {
  if (!canDelegate(env,actor,access.pages,target,page)) return false;
  if(superAdmin(env,actor)) return true;
  if(!access.policyEnabled) return false;
  return canSeePolicyMember(env,actor,access,target) && access.grants["access-control"].actions.includes("manage") && access.grants["access-control"].scope!=="own";
}
export function canGrantPolicy(env:Env,actor:Member,access:AccessState,target:Member,page:Page,candidate:Grant) {
  if(!canManagePolicyMember(env,actor,access,target,page)) return false;
  if(superAdmin(env,actor)) return true;
  const ceiling=access.grants[page], department=normalizedDepartment(actor.department);
  if(!candidate.actions.length) return true;
  if(ceiling.scope==="own" || (ceiling.scope==="department" && (!department || department!==normalizedDepartment(target.department)))) return false;
  return grantWithin(candidate,ceiling);
}
export function canDelegate(env: Env, actor: Member, actorPages: Page[], target: Member, page: Page) {
  if (!actor.active || actor.role!=="admin" || !target.active || superAdmin(env,target) || !eligible(target,page)) return false;
  if (superAdmin(env,actor)) return true;
  return actor.id!==target.id && target.role==="officer" && actorPages.includes("access-control") && actorPages.includes(page);
}
/** Page gates supplement, never replace, the route's existing role/ownership checks. */
export function routePages(path: string): Page[] | null {
  const parts = path.replace(/^\/api\/portal\/?/,"").split("/").filter(Boolean);
  const [root, sub] = parts;
  if (["me","notifications"].includes(root)) return [];
  if (root==="checklists") return ["team","manage"];
  if (root==="access-control" || root==="observability") return ["access-control"];
  if (root==="directory") return ["departments","calendar","manage"];
  if (root==="advanced") {
    if (sub==="status" || sub==="me") return ["advanced"];
    if (sub==="members" && parts[2]==="invites") return ["advanced-invites"];
    if (sub==="members") return ["advanced-departments","advanced-office","advanced-advisors","advanced-motions","advanced-calendar","advanced-calendar-control","advanced-checklists","advanced-training","advanced-tools","advanced-awards"];
    if (sub==="calendar") return parts[2]==="levels" ? ["advanced-calendar-control"] : parts[2]==="notion" ? ["advanced-calendar","advanced-calendar-control"] : ["advanced-calendar"];
    if (sub==="deadlines") return ["advanced-calendar"];
    const key = "advanced-"+sub;
    if (isPage(key)) return [key];
    if (sub==="applications") return ["advanced"]; // separately hard-blocked
    return null;
  }
  const map: Record<string,Page> = {
    access:"team", audit:"manage", calendar:"calendar", checklists:"manage", deadlines:"calendar", emails:"emails",
    finance:"finance", inventory:"inventory", lounge:"inventory", "org-requests":"inventory", members:"team",
    notion:"team", plans:"plans", reports:"reports", requests:"requests", settings:"plans", site:"website", training:"training",
  };
  return Object.hasOwn(map,root) ? [map[root]] : null;
}
export function assertPageAccess(path: string, pages: Page[]) {
  const required=routePages(path);
  if (required===null || (required.length && !required.some(p=>pages.includes(p)))) throw new HttpError(403,"You do not have access to this portal feature.");
}

export function initialDenials(env: Env, actor: Member, pages: Page[], email: string) {
  if (superAdmin(env,actor) || !env.DB) return [];
  const keys=(Object.keys(PAGES) as Page[]).filter(p=>eligible({role:"officer"},p)&&!pages.includes(p));
  return keys.map(page=>env.DB!.prepare("INSERT INTO portal_page_permissions(member_id,page,allowed) SELECT id,?1,0 FROM members WHERE email=?2").bind(page,email));
}

