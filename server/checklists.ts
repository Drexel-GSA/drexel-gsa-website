/** Onboarding and handover steps. Who may tick each: "self", or "admin" for access grants. */
export type Step = { key: string; title: string; detail: string; by: "self" | "admin" };

export const CHECKLISTS: Record<"onboard" | "handover", Step[]> = {
  onboard: [
    { key: "notion", title: "Invited to the GSA Notion workspace", detail: "Admin invites their Drexel email to GSA and the right teamspace.", by: "admin" },
    { key: "portal-profile", title: "Portal profile filled in", detail: "Program, graduation term and photo under Team.", by: "self" },
    { key: "drive", title: "Shared drive and department folder access", detail: "Admin shares the department folder with them by name, not by link.", by: "admin" },
    { key: "dragonlink", title: "DragonLink officer role", detail: "Added as an officer on the GSA DragonLink page.", by: "admin" },
    { key: "email-lists", title: "Added to board email lists", detail: "Board distribution list and any department list.", by: "admin" },
    { key: "privacy", title: "Finished Student privacy basics", detail: "In Training. Required before handling any member data.", by: "self" },
    { key: "trainings", title: "Finished the department's required training", detail: "In Training, for example Travel award review or SORC card.", by: "self" },
    { key: "about-page", title: "About-page bio and photo sent", detail: "In Website, About page. An admin decides when it shows.", by: "self" },
    { key: "meet-chair", title: "Met the outgoing officer or department lead", detail: "Read their handover notes and ask questions.", by: "self" },
  ],
  handover: [
    { key: "notes", title: "Handover notes written", detail: "What's in progress, key contacts, deadlines and lessons learned, in the department's Notion page.", by: "self" },
    { key: "files", title: "Files moved to the shared department folder", detail: "Nothing important left only in a personal drive or inbox.", by: "self" },
    { key: "items", title: "Equipment and SORC card returned", detail: "Nothing still checked out to them.", by: "self" },
    { key: "open-tasks", title: "Open tasks reassigned", detail: "Calendar tasks and requests moved to the incoming officer.", by: "self" },
    { key: "access-removed", title: "Access removed", detail: "Notion, Drive, DragonLink, Canva, social accounts and email lists. Recorded in the access register.", by: "admin" },
    { key: "portal-offboarded", title: "Offboarded in the portal", detail: "Done last, after everything above.", by: "admin" },
  ],
};
