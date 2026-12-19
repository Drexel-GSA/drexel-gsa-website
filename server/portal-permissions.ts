import { bootstrapAdmins } from "./auth.ts";
import { HttpError } from "./http.ts";
import type { Env, Member } from "./types.ts";

export const PAGES = {
  calendar:"Calendar", plans:"Event plans", finance:"Finance", inventory:"Inventory", resources:"Resources",
  departments:"Departments", team:"Team", training:"Training", website:"Website", emails:"Emails",
  manage:"Manage / audit", requests:"Requests", reports:"Monthly reports", "access-control":"Access control",
  advanced:"Advanced tools", "advanced-finance":"Advanced finance", "advanced-calendar":"Advanced calendar",
  "advanced-calendar-control":"Calendar access", "advanced-checklists":"Advanced checklists", "advanced-departments":"Advanced departments",
  "advanced-training":"Advanced lessons", "advanced-library":"Documents", "advanced-motions":"Votes",
  "advanced-advisors":"Advisors", "advanced-office":"Office access", "advanced-tools":"Tool permissions",
  "advanced-invites":"Invites", "advanced-awards":"Awards",
} as const;
export type Page = keyof typeof PAGES;
export const FEATURES = {
  ADVANCED_PORTAL_ENABLED:"Advanced tools", ADVANCED_NOTION_ENABLED:"Advanced Notion",
  ADVANCED_AWARDS_ENABLED:"Awards", ADVANCED_APPLICATIONS_ENABLED:"Applications", ADVANCED_RECEIPTS_ENABLED:"Receipts",
} as const;
export type Feature = keyof typeof FEATURES;
export type Flags = Record<Feature, boolean>;
export type PermissionRow = { member_id:number; page:string; allowed:number };
export type AccessState = { superAdmin:boolean; pages:Page[]; flags:Flags };
export const lockedFeature = (key: Feature) => key === "ADVANCED_APPLICATIONS_ENABLED" || key === "ADVANCED_RECEIPTS_ENABLED";
export const isPage = (s: unknown): s is Page => typeof s === "string" && Object.hasOwn(PAGES,s);
export const isFeature = (s: unknown): s is Feature => typeof s === "string" && Object.hasOwn(FEATURES,s);
export const superAdmin = (env: Env, member: Pick<Member,"email"|"role"|"active">) =>
  !!member.active && member.role === "admin" && bootstrapAdmins(env).includes(member.email.toLowerCase());
const eligible = (m: Pick<Member,"role">, p: Page) => m.role === "admin" || !(p.startsWith("advanced") || ["manage","access-control"].includes(p));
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
export async function loadAccess(env: Env & { DB: NonNullable<Env["DB"]> }, member: Member): Promise<AccessState> {
  const [permissions, features] = await env.DB.batch([
    env.DB.prepare("SELECT member_id,page,allowed FROM portal_page_permissions WHERE member_id = ?1").bind(member.id),
    env.DB.prepare("SELECT feature,enabled FROM portal_feature_switches"),
  ]);
  return { superAdmin:superAdmin(env,member), pages:allowedPages(env,member,permissions.results as PermissionRow[]), flags:effectiveFlags(env,features.results as {feature:string;enabled:number}[]) };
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
  if (root==="access-control") return ["access-control"];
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
