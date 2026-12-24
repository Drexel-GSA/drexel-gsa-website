/** Exact method/path inventory for the organizational policy. Unknown endpoints fail closed.
 * Scopes other than "all" are only admitted when a handler has explicit record-level enforcement.
 * Legacy authorization checks remain a separate ceiling.
 */
import { HttpError } from "./http.ts";
import { routePages, type AccessState, type Page } from "./portal-permissions.ts";
import type { Action, Scope } from "./department-policy.ts";
import type { D1Database, PortalData } from "./types.ts";

type RouteRule = [path: string, method: string, action: Action, scoped: boolean];
const ROUTES: RouteRule[] = [
  ["access", "GET", "view", true],
  ["access", "POST", "manage", false],
  ["access-control", "GET", "view", true],
  ["observability", "GET", "view", true],
  ["observability", "POST", "manage", true],
  ["observability/traffic", "GET", "view", true],
  ["access-control", "PATCH", "manage", true],
  ["access-control/policy", "GET", "view", true],
  ["access-control/preview", "GET", "view", true],
  ["access-control/workflow", "GET", "manage", true],
  ["access-control/reconciliation", "GET", "manage", true],
  ["access-control/reconciliation", "POST", "manage", true],
  ["access-control/workflow", "POST", "manage", true],
  ["access-control/policy", "PATCH", "manage", true],
  ["advanced/advisors", "GET", "view", false],
  ["advanced/advisors", "POST", "manage", false],
  ["advanced/applications", "GET", "view", false],
  ["advanced/awards", "GET", "view", false],
  ["advanced/awards", "POST", "create", false],
  ["advanced/awards/rota", "PUT", "manage", false],
  ["advanced/awards/settings", "PUT", "manage", false],
  ["advanced/calendar/levels", "GET", "view", false],
  ["advanced/calendar/levels", "PUT", "manage", false],
  ["advanced/calendar/notion", "GET", "view", false],
  ["advanced/calendar/notion", "POST", "manage", false],
  ["advanced/checklists", "GET", "view", false],
  ["advanced/checklists/finish", "POST", "approve", false],
  ["advanced/checklists/marks", "PUT", "edit", false],
  ["advanced/checklists/steps", "POST", "manage", false],
  ["advanced/deadlines", "GET", "view", false],
  ["advanced/deadlines", "POST", "create", false],
  ["advanced/finance", "GET", "view", false],
  ["advanced/finance/notion", "GET", "view", false],
  ["advanced/finance/notion", "POST", "manage", false],
  ["advanced/finance/budgets", "POST", "manage", false],
  ["advanced/finance/lines", "POST", "manage", false],
  ["advanced/finance/orgs", "POST", "manage", false],
  ["advanced/finance/raised", "POST", "manage", false],
  ["advanced/finance/spend", "POST", "create", false],
  ["advanced/finance/years", "POST", "manage", false],
  ["advanced/finance/years", "PATCH", "manage", false],
  ["advanced/library", "GET", "view", false],
  ["advanced/library", "POST", "create", false],
  ["advanced/library/sync", "POST", "manage", false],
  ["advanced/me", "GET", "view", true],
  ["advanced/members", "GET", "view", false],
  ["advanced/members/invites", "GET", "view", false],
  ["advanced/members/invites", "POST", "manage", false],
  ["advanced/motions", "GET", "view", false],
  ["advanced/motions", "POST", "create", false],
  ["advanced/office", "GET", "view", false],
  ["advanced/office", "POST", "create", false],
  ["advanced/status", "GET", "view", true],
  ["advanced/tools", "GET", "view", false],
  ["advanced/tools", "PUT", "manage", false],
  ["advanced/training", "GET", "view", false],
  ["advanced/training", "POST", "manage", false],
  ["audit", "GET", "view", false],
  ["calendar", "GET", "view", false],
  ["calendar/leads", "POST", "edit", false],
  ["calendar/tasks", "POST", "create", false],
  ["deadlines", "GET", "view", false],
  ["deadlines", "POST", "create", false],
  ["directory", "GET", "view", true],
  ["emails/ai", "POST", "create", false],
  ["finance", "GET", "view", false],
  ["finance/budget", "PUT", "manage", false],
  ["finance/card", "POST", "create", false],
  ["finance/purchases", "POST", "create", false],
  ["inventory", "GET", "view", false],
  ["inventory/items", "POST", "create", false],
  ["inventory/loans", "POST", "create", false],
  ["lounge", "GET", "view", false],
  ["lounge", "POST", "create", false],
  ["members", "GET", "view", true],
  ["members", "POST", "manage", false],
  ["notion", "GET", "view", false],
  ["notion", "POST", "manage", false],
  ["notion/file", "GET", "view", false],
  ["plans", "GET", "view", true],
  ["plans", "POST", "create", true],
  ["reports", "GET", "view", true],
  ["reports", "POST", "edit", true],
  ["reports/rollup", "GET", "view", true],
  ["requests", "GET", "view", false],
  ["settings/sl-lead", "PUT", "manage", false],
  ["site/assets", "POST", "create", false],
  ["site/docs", "GET", "view", false],
  ["site/docs", "POST", "create", false],
  ["site/options", "GET", "view", false],
  ["site/reviews", "GET", "view", false],
  ["site/reviews", "PATCH", "approve", false],
  ["site/team", "GET", "view", false],
  ["site/team/publish", "POST", "approve", false],
  ["site/team/sync", "POST", "manage", false],
  ["site/types", "GET", "view", false],
  ["training", "GET", "view", true],
  ["training", "POST", "manage", false],
  ["access/[id]", "PATCH", "manage", false],
  ["advanced/advisors/[id]", "PATCH", "manage", false],
  ["advanced/applications/[id]", "PATCH", "approve", false],
  ["advanced/applications/[id]/resume", "GET", "view", false],
  ["advanced/awards/[id]", "DELETE", "manage", false],
  ["advanced/awards/[id]", "PATCH", "edit", false],
  ["advanced/checklists/steps/[id]", "PATCH", "manage", false],
  ["advanced/deadlines/[id]", "DELETE", "manage", false],
  ["advanced/deadlines/[id]", "PATCH", "edit", false],
  ["advanced/finance/budgets/[id]", "DELETE", "manage", false],
  ["advanced/finance/budgets/[id]", "PATCH", "manage", false],
  ["advanced/finance/event/[id]", "GET", "view", false],
  ["advanced/finance/lines/[id]", "DELETE", "manage", false],
  ["advanced/finance/lines/[id]", "PATCH", "manage", false],
  ["advanced/finance/orgs/[id]", "DELETE", "manage", false],
  ["advanced/finance/orgs/[id]", "PATCH", "manage", false],
  ["advanced/finance/raised/[id]", "DELETE", "manage", false],
  ["advanced/finance/spend/[id]", "DELETE", "manage", false],
  ["advanced/finance/spend/[id]", "PATCH", "edit", false],
  ["advanced/finance/spend/[id]/receipt", "GET", "view", false],
  ["advanced/finance/spend/[id]/receipt", "PUT", "edit", false],
  ["advanced/library/[id]", "DELETE", "manage", false],
  ["advanced/library/[id]", "GET", "view", false],
  ["advanced/library/[id]", "PATCH", "edit", false],
  ["advanced/library/[id]/file", "GET", "view", false],
  ["advanced/library/[id]/file", "POST", "create", false],
  ["advanced/motions/[id]", "GET", "view", false],
  ["advanced/motions/[id]", "POST", "approve", false],
  ["advanced/motions/[id]/vote", "POST", "edit", false],
  ["advanced/office/[id]", "PATCH", "edit", false],
  ["advanced/training/[slug]", "GET", "view", false],
  ["advanced/training/[slug]", "PATCH", "manage", false],
  ["advanced/training/[slug]/check", "POST", "edit", false],
  ["advanced/training/[slug]/complete", "DELETE", "edit", false],
  ["advanced/training/[slug]/complete", "POST", "edit", false],
  ["advanced/training/[slug]/copy", "POST", "manage", false],
  ["advanced/training/[slug]/files", "POST", "manage", false],
  ["advanced/training/[slug]/progress", "DELETE", "edit", false],
  ["advanced/training/[slug]/progress", "PUT", "edit", false],
  ["advanced/training/[slug]/publish", "POST", "approve", false],
  ["advanced/training/[slug]/submit", "POST", "edit", false],
  ["advanced/training/files/[id]", "GET", "view", false],
  ["calendar/tasks/[id]", "DELETE", "manage", false],
  ["calendar/tasks/[id]", "PATCH", "edit", false],
  ["checklists/[id]", "GET", "view", true],
  ["checklists/[id]", "POST", "edit", true],
  ["deadlines/[id]", "DELETE", "manage", false],
  ["deadlines/[id]", "PATCH", "edit", false],
  ["finance/card/[id]", "PATCH", "edit", false],
  ["finance/purchases/[id]", "PATCH", "edit", false],
  ["inventory/items/[id]", "PATCH", "manage", false],
  ["inventory/loans/[id]", "PATCH", "edit", false],
  ["lounge/[id]", "PATCH", "edit", false],
  ["members/[id]", "PATCH", "manage", false],
  ["members/[id]/files/[kind]", "DELETE", "edit", true],
  ["members/[id]/files/[kind]", "GET", "view", true],
  ["members/[id]/files/[kind]", "PUT", "edit", true],
  ["members/[id]/offboard", "POST", "manage", false],
  ["members/[id]/profile", "GET", "view", true],
  ["members/[id]/profile", "PATCH", "edit", true],
  ["org-requests/[id]", "PATCH", "approve", false],
  ["plans/[id]", "DELETE", "manage", true],
  ["plans/[id]", "PATCH", "edit", true],
  ["plans/[id]/steps", "POST", "edit", true],
  ["plans/[id]/swarm", "GET", "view", true],
  ["plans/[id]/swarm", "POST", "edit", true],
  ["plans/[id]/workflow-tasks", "GET", "view", true],
  ["plans/[id]/workflow-tasks", "POST", "edit", true],
  ["requests/[id]", "DELETE", "manage", false],
  ["requests/[id]", "GET", "view", false],
  ["requests/[id]", "PATCH", "edit", false],
  ["site/docs/[id]", "DELETE", "manage", false],
  ["site/docs/[id]", "GET", "view", false],
  ["site/docs/[id]", "PUT", "edit", false],
  ["site/docs/[id]/publish", "POST", "approve", false],
  ["site/docs/[id]/review", "POST", "edit", false],
  ["site/team/[id]", "PUT", "edit", false],
  ["training/[slug]/complete", "DELETE", "edit", true],
  ["training/[slug]/complete", "POST", "edit", true],
  ["training/[slug]/quest", "GET", "view", true],
  ["training/[slug]/quest", "POST", "edit", true],
 ];
const matches = (template: string, actual: string) => {
  const a = template.split("/"), b = actual.split("/");
  return a.length === b.length && a.every((value, i) => value.startsWith("[") ? b[i].length > 0 : value === b[i]);
};
export function routeAction(path: string, method: string): {action: Action; scoped: boolean} | null {
  const actual = path.replace(/^\/api\/portal\//, "").replace(/\/$/, "");
  const rule = ROUTES.find(([p, m]) => m === (method === "HEAD" ? "GET" : method) && matches(p, actual));
  return rule ? {action: rule[2], scoped: rule[3]} : null;
}
export function assertActionAccess(path: string, method: string, access: AccessState): void {
  if (!access.policyEnabled || access.superAdmin) return;
  // Only the member's own identity and notification inbox are accessible without a page grant.
  const normalized = path.replace(/\/$/, "");
  if (normalized === "/api/portal/me" && ["GET", "HEAD"].includes(method)) return;
  if (normalized === "/api/portal/notifications" && ["GET","HEAD","POST"].includes(method)) return;
  const route = routeAction(path, method);
  const pages = routePages(path);
  if (!route || !pages?.length || !pages.some(p =>
      access.pages.includes(p) && access.grants[p]?.actions.includes(route.action)
      && (access.grants[p].scope === "all" || (route.scoped && ["own","department"].includes(access.grants[p].scope))))) {
    throw new HttpError(403, "Your portal permission does not allow this operation or data scope.");
  }
}
export function pageScope(data: PortalData, page: Page, action: Action = "view"): Scope {
  const a = data.access;
  if (!a?.policyEnabled || a.superAdmin) return "all";
  const grant = a.grants[page];
  return a.pages.includes(page) && grant?.actions.includes(action) ? grant.scope : "none";
}
export function requireAction(data: PortalData, page: Page, action: Action) {
  if (pageScope(data, page, action) === "none") throw new HttpError(403, "Your portal permission does not allow this operation.");
}
export function requireRootForPolicy(data: PortalData) {
  if (data.access?.policyEnabled && !data.access.superAdmin) throw new HttpError(403, "Only the super admin may change organizational identity or security settings while role policies are active.");
}
const equal = (a: unknown, b: unknown) => typeof a === "string" && typeof b === "string" && !!a.trim() && a.trim().toLowerCase() === b.trim().toLowerCase();
export function inDepartment(data: PortalData, department: unknown) { return equal(data.member.department, department); }
export function ownRecord(data: PortalData, id?: number | null, email?: unknown) { return id === data.member.id || equal(data.member.email, email); }
export function scopeMatches(data: PortalData, scope: Scope, record: {department?: unknown; memberId?: number | null; email?: unknown}) {
  return scope === "all" || (scope === "department" && inDepartment(data, record.department)) || (scope === "own" && ownRecord(data, record.memberId, record.email));
}
export function requireScope(data: PortalData, scope: Scope, record: Parameters<typeof scopeMatches>[2]) {
  if (!scopeMatches(data, scope, record)) throw new HttpError(403, "That record is outside your permitted data scope.");
}
export async function requireMemberScope(db: D1Database, data: PortalData, scope: Scope, memberId: number) {
  if (scope === "all") return;
  if (scope === "own") return requireScope(data, scope, {memberId});
  const member = await db.prepare("SELECT department FROM members WHERE id=?1").bind(memberId).first<{department:string|null}>();
  requireScope(data, scope, {memberId,department:member?.department});
}
/** Alternatives are allowed only for the same specific record, never by borrowing another page's action. */
export async function requireChecklistScope(db: D1Database, data: PortalData, action: Action, memberId: number) {
  const scopes = ["team","manage"].map(p => pageScope(data, p as Page, action));
  if (scopes.includes("all") || (scopes.includes("own") && memberId === data.member.id)) return;
  if (scopes.includes("department")) return requireMemberScope(db,data,"department",memberId);
  throw new HttpError(403,"That checklist is outside your permitted data scope.");
}

