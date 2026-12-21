import { ORG_ROLES, ROLE_LABELS, type OrgRole, type Grant } from "./department-policy.ts";
import { memberAccess, PAGES, type AccessState, type PolicySnapshot, type Flags, type Page } from "./portal-permissions.ts";
import type { Member } from "./types.ts";

export type PreviewSection = { id: string; label: string; group: string };
/** Matches consolidated portal navigation. The Requests menu respects either authorized request category. */
export function previewSections(access: AccessState, role: Member["role"], department: string|null = null): PreviewSection[] {
  const has = (page: string) => access.pages.includes(page as Page);
  const admin = role === "admin";
  const pilot = (page: string) => admin && has("advanced") && has("advanced-" + page) && !!access.flags.ADVANCED_PORTAL_ENABLED;
  const base = (id: Page) => has(id) && (!["manage", "access-control"].includes(id) || admin);
  const viewAll=(page:Page)=>has(page)&&(!access.policyEnabled||access.superAdmin||(access.grants[page].scope==="all"&&access.grants[page].actions.includes("view")));
  const sections: (PreviewSection & { visible: boolean })[] = [
    { id: "home", label: "Home", group: "Workspace", visible: true },
    { id: "calendar", label: "Calendar", group: "Workspace", visible: base("calendar") || pilot("calendar") || pilot("calendar-control") },
    { id: "plans", label: "Event plans", group: "Workspace", visible: base("plans") },
    { id: "requests", label: "Requests", group: "Workspace", visible: viewAll("requests") || (viewAll("inventory") && (admin || department==="Student Life")) },
    { id: "team", label: "Team", group: "Team & knowledge", visible: base("team") || pilot("invites") },
    { id: "departments", label: "Departments", group: "Team & knowledge", visible: base("departments") || pilot("departments") || (pilot("awards") && !!access.flags.ADVANCED_AWARDS_ENABLED) },
    { id: "training", label: "Training", group: "Team & knowledge", visible: base("training") || pilot("training") },
    { id: "resources", label: "Resources", group: "Team & knowledge", visible: base("resources") },
    { id: "library", label: "Documents", group: "Team & knowledge", visible: pilot("library") },
    { id: "finance", label: "Finance", group: "Operations", visible: base("finance") || pilot("finance") },
    { id: "inventory", label: "Inventory", group: "Operations", visible: base("inventory") },
    { id: "website", label: "Website", group: "Operations", visible: base("website") },
    { id: "emails", label: "Emails", group: "Operations", visible: base("emails") },
    { id: "votes", label: "Votes", group: "Administration", visible: pilot("motions") },
    { id: "manage", label: "Manage", group: "Administration", visible: base("manage") || ["checklists", "advisors", "office"].some(pilot) },
    { id: "access-control", label: "Access control", group: "Administration", visible: base("access-control") || pilot("tools") },
  ];
  return sections.filter(s => s.visible).map(({ id, label, group }) => ({ id, label, group }));
}

/** A position template only. Never impersonate, load an actual member, or apply an individual exception. */
export function previewRole(position: OrgRole, department: string | null, role: Member["role"], policy: PolicySnapshot, flags: Flags, now = Date.now()) {
  const synthetic: Member = { id: 0, email: "", name: "Role preview", active: 1, title: ROLE_LABELS[position], department, role,
    created_at: "", updated_at: "", offboarded_at: null };
  // An executive template assumes the required underlying admin account, not the previewer's identity.
  if (position === "president" || position === "evp") synthetic.role = "admin";
  const scoped = { positions: [{ member_id: 0, position }], rules: policy.rules.filter(r => r.subject_type !== "member") };
  const current = memberAccess({}, synthetic, [], flags, { ...scoped, enabled: policy.enabled }, now);
  const enforced = memberAccess({}, synthetic, [], flags, { ...scoped, enabled: true }, now);
  const rows = (access: AccessState) => (Object.keys(PAGES) as Page[]).map(page => {
    const advanced = page.startsWith("advanced");
    const featureOff = advanced && (!flags.ADVANCED_PORTAL_ENABLED || (page === "advanced-awards" && !flags.ADVANCED_AWARDS_ENABLED));
    return { page, label: PAGES[page], visible: access.pages.includes(page) && (!advanced || access.pages.includes("advanced")) && !featureOff, featureOff, grant: access.grants[page] as Grant };
  });
  return { position, department, role: synthetic.role, policyEnabled: current.policyEnabled, enforcementEnabled: policy.enabled, roles: ORG_ROLES,
    current: rows(current), enforced: rows(enforced), currentSections: previewSections(current, synthetic.role,department), enforcedSections: previewSections(enforced, synthetic.role,department) };
}
