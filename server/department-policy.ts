/**
 * Organizational policy is separate from authentication and the legacy admin/officer role.
 * It can narrow that existing access, never turn an officer into an admin or bypass a page deny,
 * a feature switch, record guard, or privacy lock. Bootstrap authority is resolved by auth.
 */
import type { Member } from "./types.ts";

export const ORG_ROLES = ["president", "evp", "vp", "chair", "member", "volunteer", "advisor"] as const;
export type OrgRole = typeof ORG_ROLES[number];
export const ACTIONS = ["view", "create", "edit", "manage", "approve"] as const;
export type Action = typeof ACTIONS[number];
export const SCOPES = ["none", "own", "department", "all"] as const;
export type Scope = typeof SCOPES[number];
export const SUBJECT_TYPES = ["role", "department", "member"] as const;
export type SubjectType = typeof SUBJECT_TYPES[number];
export type Grant = { actions: Action[]; scope: Scope };
export type RuleRow = {
  subject_type: SubjectType;
  subject_key: string;
  page: string;
  actions: string;
  scope: Scope;
  expires_at: string | null;
  updated_by?: string;
  updated_at?: string;
};
export type PositionRow = { member_id: number; position: OrgRole; updated_by?: string; updated_at?: string };
export type PolicySettings = { enabled: number };
type PolicyMember = Pick<Member, "id" | "role" | "active" | "title" | "department">;

export const ROLE_LABELS: Record<OrgRole, string> = {
  president: "President", evp: "Executive Vice President", vp: "Vice President",
  chair: "Chair", member: "Board member", volunteer: "Volunteer", advisor: "Advisor",
};

export const isOrgRole = (value: unknown): value is OrgRole =>
  typeof value === "string" && (ORG_ROLES as readonly string[]).includes(value);
export const isAction = (value: unknown): value is Action =>
  typeof value === "string" && (ACTIONS as readonly string[]).includes(value);
export const isScope = (value: unknown): value is Scope =>
  typeof value === "string" && (SCOPES as readonly string[]).includes(value);

export function normalizedDepartment(value: string | null | undefined): string | null {
  const department = value?.trim().toLowerCase().replace(/\s+/g, " ");
  // "|" separates the department from its organizational position in a stable key.
  return department && department.length <= 100 && !/[|\u0000-\u001f\u007f]/.test(department) ? department : null;
}

export function departmentSubject(department: string | null | undefined, role: OrgRole): string | null {
  const key = normalizedDepartment(department);
  return key && isOrgRole(role) ? `${key}|${role}` : null;
}

/** Recognize complete title words, never substring matches such as "assistant to president". */
export function inferOrgRole(member: Pick<Member, "role" | "title">): OrgRole {
  const title = (member.title ?? "").trim().toLowerCase().replace(/[.]/g, "").replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ");
  // Executive positions with global defaults require existing legacy admin status.
  // Officer titles never implicitly acquire executive permissions.
  if (/^(?:gsa )?president$/.test(title)) return member.role === "admin" ? "president" : "member";
  if (/^(?:gsa )?(?:executive[ -]+vice[ -]+president|executive[ -]+vp|evp)(?:$|[ ,:–-])/.test(title)) return member.role === "admin" ? "evp" : "member";
  if (/^(?:gsa )?(?:vice[ -]+president|vp)(?:$|[ ,:–-])/.test(title) || /^(?:academic affairs|student life|student governance|student government|finance|communications) (?:vice president|vp)$/.test(title)) return "vp";
  if (/^(?:gsa )?(?:co[ -]?)?chair(?:$|[ ,:–-])/.test(title) || /(?:^|\s)(?:co[ -]?)?chair$/.test(title)) return "chair";
  if (/^(?:gsa )?advis[oe]r(?:$|[ ,:–-])/.test(title)) return "advisor";
  if (/^(?:volunteer|committee member)(?:$|[ ,:–-])/.test(title)) return "volunteer";
  return "member";
}

export function denyGrant(): Grant { return { scope: "none", actions: [] }; }
function grant(scope: Scope, ...actions: Action[]): Grant {
  return { scope, actions: ACTIONS.filter(action => actions.includes(action)) };
}
export function validGrant(value: unknown): value is Grant {
  if (!value || typeof value !== "object") return false;
  const { actions, scope } = value as Partial<Grant>;
  if (!isScope(scope) || !Array.isArray(actions) || !actions.every(isAction) || new Set(actions).size !== actions.length) return false;
  if (scope === "none") return actions.length === 0;
  return actions.length > 0 && actions.includes("view");
}

/**
 * Compare action and scope ceilings. Callers delegating to another person must also enforce
 * identity and department boundaries (a member's "own" records never belong to their delegate).
 */
export function grantWithin(candidate: Grant, ceiling: Grant): boolean {
  if (!validGrant(candidate) || !validGrant(ceiling)) return false;
  return SCOPES.indexOf(candidate.scope) <= SCOPES.indexOf(ceiling.scope)
    && candidate.actions.every(action => ceiling.actions.includes(action));
}

function withDepartment(member: PolicyMember, ...actions: Action[]): Grant {
  return normalizedDepartment(member.department) ? grant("department", ...actions) : denyGrant();
}

/** Secure built-in templates. A custom rule can replace these defaults page by page. */
export function defaultGrant(member: PolicyMember, position: OrgRole, page: string): Grant {
  if (!member.active || !isOrgRole(position)) return denyGrant();
  if (position === "advisor") return ["team", "calendar", "resources", "departments"].includes(page) ? grant("all", "view") : denyGrant();
  const dep = normalizedDepartment(member.department);
  if ((position === "president" || position === "evp") && member.role === "admin")
    return grant("all", ...ACTIONS);
  // If expressly assigned an executive title without the underlying admin role, don't infer broad authority.
  const leader = position === "vp" || position === "chair";
  const vp = position === "vp";

  if (page === "calendar" || page === "resources" || page === "departments" || page === "team")
    return grant("all", "view");
  if (page === "training") return grant("own", "view", "create", "edit");
  // Additional modules opened to the board. Each module still decides what a person sees inside it:
  // Finance by its tool levels (own department's budget; Finance manages), the calendar by department levels.
  if (page === "advanced") return grant("all", "view");
  if (page === "advanced-motions") return grant("all", "view", "edit"); // see and cast votes; admins create and decide
  if (page === "advanced-calendar") return leader
    ? (vp ? grant("all", "view", "create", "edit", "manage") : grant("all", "view", "create", "edit"))
    : grant("all", "view");
  if (page === "advanced-finance") {
    if (!leader) return denyGrant();
    if (vp && dep === "finance") return grant("all", ...ACTIONS);
    return grant("all", "view", "create", "edit");
  }
  if (page === "access-control") return member.role === "admin" && vp ? grant("all", "view", "manage") : denyGrant();

  if (!leader) return denyGrant();
  if (page === "plans") return vp
    ? withDepartment(member, "view", "create", "edit", "manage")
    : withDepartment(member, "view", "create", "edit");
  if (page === "reports") return withDepartment(member, "view", "create", "edit");
  if (page === "finance") {
    if (vp && dep === "finance") return grant("all", ...ACTIONS);
    return withDepartment(member, "view", "create", "edit");
  }
  if (page === "website" && dep === "communications")
    return vp ? grant("all", ...ACTIONS) : grant("all", "view", "create", "edit");
  if (page === "emails" && dep === "communications") return grant("all", "view", "create", "edit");
  if (page === "inventory" && dep === "student life")
    return vp ? grant("all", ...ACTIONS) : grant("all", "view", "create", "edit");
  if (page === "requests" && (dep === "student governance" || dep === "student government"))
    return vp ? grant("all", ...ACTIONS) : grant("all", "view", "edit");

  return denyGrant();
}

/** A rule expires at its UTC instant; malformed persisted rules fail closed instead of granting more. */
function readRule(rule: RuleRow, now: number): Grant | null {
  if (rule.expires_at !== null) {
    const time = Date.parse(rule.expires_at);
    if (!Number.isFinite(time)) return denyGrant();
    if (time <= now) return null;
  }
  try {
    const value: unknown = { actions: JSON.parse(rule.actions), scope: rule.scope };
    return validGrant(value) ? grant(value.scope, ...value.actions) : denyGrant();
  } catch { return denyGrant(); }
}

/**
 * Select the most specific still-active rule: member > department+role > role > built-in.
 * Explicit "none" is a deny; expired rules are ignored (lower-level defaults apply again).
 */
export function effectiveGrant(member: PolicyMember, position: OrgRole, page: string, rules: readonly RuleRow[], now: number | Date = Date.now()): Grant {
  if (!member.active || !isOrgRole(position)) return denyGrant();
  const time = typeof now === "number" ? now : now.getTime();
  if (!Number.isFinite(time)) return denyGrant();
  const subjects: [SubjectType, string | null][] = [
    ["member", String(member.id)],
    ["department", departmentSubject(member.department, position)],
    ["role", position],
  ];
  for (const [type, key] of subjects) {
    if (key === null) continue;
    const row = rules.find(rule => rule.subject_type === type && rule.subject_key === key && rule.page === page);
    if (!row) continue;
    const selected = readRule(row, time);
    if (selected === null) continue;
    // A scoped rule without a usable department cannot accidentally view everything.
    return selected.scope === "department" && !normalizedDepartment(member.department) ? denyGrant() : selected;
  }
  return defaultGrant(member, position, page);
}
