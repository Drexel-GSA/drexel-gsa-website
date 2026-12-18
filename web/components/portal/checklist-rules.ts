/** Joining and leaving checklists, shared by the page (browser) and the API. No network or React here. */

export type ChecklistKind = "joining" | "leaving";
export type Step = {
  id: number;
  kind: ChecklistKind;
  title: string;
  detail: string | null;
  owner: string | null;
  departments: string | null;
  auto: string | null;
  sort: number;
};
/** What the portal already knows about one person. */
export type Facts = {
  profileDone: boolean;
  trainingDone: boolean;
  office: { active: boolean; toTakeBack: boolean };
  /** Systems with access still recorded as open in the Access register. */
  systems: string[];
  /** Marked as sent the welcome email (Manage → Invite to the team). */
  invited?: boolean;
};
export type Mark = { step_id: number; state: "done" | "skipped"; marked_at: string; marked_by: string };
export type Item = Step & { state: "done" | "skipped" | "open"; how: "auto" | "marked" | null; marked_by: string | null; marked_at: string | null };

export const AUTO_LABEL: Record<string, string> = { profile: "Profile complete", training: "Required training", office: "Office access", invited: "Welcome email sent" };
export const autoLabel = (auto: string) => AUTO_LABEL[auto] ?? (auto.startsWith("system:") ? `Access register: ${auto.slice(7)}` : auto);

/** Does this step apply to someone in this department? Blank means everyone. */
export const appliesTo = (step: Pick<Step, "departments">, department: string | null) =>
  !step.departments || step.departments.split(",").some((d) => d.trim().toLowerCase() === (department ?? "").toLowerCase());

/** Whether the portal can see the step is done, without anyone ticking it. */
export function autoDone(auto: string | null, kind: ChecklistKind, f: Facts): boolean {
  if (!auto) return false;
  if (auto === "profile") return f.profileDone;
  if (auto === "training") return f.trainingDone;
  if (auto === "invited") return kind === "joining" && Boolean(f.invited);
  if (auto === "office") return kind === "joining" ? f.office.active : !f.office.toTakeBack;
  if (auto.startsWith("system:")) {
    const has = f.systems.some((s) => s.toLowerCase() === auto.slice(7).toLowerCase());
    return kind === "joining" ? has : !has;
  }
  return false;
}

/** One person's checklist: the steps that apply to them, each done, skipped or still open. A tick by hand counts as done. */
export function checklist(kind: ChecklistKind, steps: Step[], department: string | null, facts: Facts, marks: Mark[]): Item[] {
  return steps
    .filter((s) => s.kind === kind && appliesTo(s, department))
    .sort((a, b) => a.sort - b.sort || a.id - b.id)
    .map((s) => {
      const m = marks.find((x) => x.step_id === s.id);
      if (m) return { ...s, state: m.state, how: "marked" as const, marked_by: m.marked_by, marked_at: m.marked_at };
      const auto = autoDone(s.auto, kind, facts);
      return { ...s, state: auto ? ("done" as const) : ("open" as const), how: auto ? ("auto" as const) : null, marked_by: null, marked_at: null };
    });
}

export const progress = (items: Pick<Item, "state">[]) => ({ done: items.filter((i) => i.state !== "open").length, total: items.length });
