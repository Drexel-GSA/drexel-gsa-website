/**
 * Event planning steps and deadlines, from the GSA Organizational Design guide:
 * - Events are scoped at least one month before the Drexel Student Life (SL) timelines.
 * - The DragonLink event form is submitted (by Student Life: the VP of Student Life does the final DragonLink submission) at least two weeks before the SL timeline
 *   for level 1 events, one month before for higher levels.
 * - High-level events are approved by the President with the EVP before the event form.
 * - Purchase requests: at least two weeks before the event (internal PR to Finance, then the SORC PR in DragonLink).
 * - Flyers, posts and volunteers: requested no later than three weeks before (one month for higher levels).
 * - After the event: attendance, feedback, outcomes and an expense summary.
 * Drexel SL's own lead time per level isn't published, so it is a setting admins can change.
 */
import type { Member } from "./types.ts";

export type Level = 1 | 2 | 3;
export type Plan = { id: number; title: string; event_date: string; level: Level; department: string; lead_member_id: number | null; needs_purchase: number; status: string };
export type StepState = { step: string; state: "todo" | "done" | "na"; link: string | null; note: string | null; done_by: string | null; done_at: string | null };

/** Days before the event that Drexel Student Life needs the event form, by level. Unconfirmed defaults. */
export const DEFAULT_SL_LEAD: Record<Level, number> = { 1: 14, 2: 21, 3: 28 };
export const SL_LEAD_KEY = "sl_lead_days";

/** "plan" means the department running the event. */
export type StepDef = {
  key: string;
  title: string;
  help: string;
  owner: "plan" | "Student Life" | "Finance" | "Executive" | "Communications";
  link?: boolean;
  levels?: Level[];
  purchase?: boolean;
  due: (eventDay: number, level: Level, slLead: number) => number;
};

const formDue = (e: number, level: Level, sl: number) => e - sl - (level === 1 ? 14 : 30);

export const STEPS: StepDef[] = [
  { key: "proposal", title: "Proposal agreed at the department meeting", help: "Scope, audience, budget and who does what. At least a month before Student Life's deadline; allow a week before the high-level event form deadline for executive review.", owner: "plan", due: (e, l, sl) => l === 1 ? e - sl - 30 : formDue(e, l, sl) - 7 },
  { key: "approval", title: "President and EVP approval", help: "Needed for high-level events before the event form goes in.", owner: "Executive", levels: [2, 3], due: (e, l, sl) => formDue(e, l, sl) - 3 },
  { key: "event_form", title: "DragonLink event form submitted", help: "Student Life submits it in DragonLink. Paste the form link.", owner: "Student Life", link: true, due: formDue },
  { key: "comms", title: "Flyer and posts requested from Communications", help: "Send the details, date, place and any RSVP link.", owner: "plan", due: (e, l) => e - (l === 1 ? 21 : 30) },
  { key: "volunteers", title: "Volunteers requested", help: "Roles and day-of tasks agreed at the department meeting.", owner: "plan", due: (e) => e - 21 },
  { key: "purchase_internal", title: "Internal purchase request sent to Finance", help: "Catering, supplies, vendors. No receipts or card details here.", owner: "plan", purchase: true, due: (e) => e - 21 },
  { key: "purchase_sorc", title: "SORC purchase request submitted in DragonLink", help: "Finance submits it. At least two weeks before the event.", owner: "Finance", purchase: true, link: true, due: (e) => e - 14 },
  { key: "report", title: "Post-event report", help: "Attendance, feedback, outcomes and an expense summary. Link the report.", owner: "plan", link: true, due: (e) => e + 7 },
];

const DAY = 86_400_000;
export const dayNum = (ymd: string) => Math.floor(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) / DAY);
export const ymd = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

export function stepsFor(plan: Pick<Plan, "level" | "needs_purchase">): StepDef[] {
  return STEPS.filter((s) => (!s.levels || s.levels.includes(plan.level)) && (!s.purchase || plan.needs_purchase));
}

export function ownerOf(step: StepDef, plan: Pick<Plan, "department">): string {
  return step.owner === "plan" ? plan.department : step.owner;
}

/** Each step with its owner, due date, state and whether it is late. */
export function schedule(plan: Plan, states: StepState[], slLead: Record<Level, number>, today: string) {
  const e = dayNum(plan.event_date);
  const t = dayNum(today);
  const byKey = new Map(states.map((s) => [s.step, s]));
  return stepsFor(plan).map((s) => {
    const st = byKey.get(s.key);
    const due = s.due(e, plan.level, slLead[plan.level] ?? DEFAULT_SL_LEAD[plan.level]);
    const state = st?.state ?? "todo";
    return {
      key: s.key,
      title: s.title,
      help: s.help,
      owner: ownerOf(s, plan),
      link: Boolean(s.link),
      due: ymd(due),
      state,
      url: st?.link ?? null,
      note: st?.note ?? null,
      done_by: st?.done_by ?? null,
      done_at: st?.done_at ?? null,
      late: state === "todo" && plan.status === "planning" && due < t,
      soon: state === "todo" && plan.status === "planning" && due >= t && due - t <= 7,
    };
  });
}

/** Change the plan itself: admins, the running department, or the lead. */
export const canEditPlan = (m: Member, plan: Pick<Plan, "department" | "lead_member_id">) =>
  m.role === "admin" || (m.department ?? "") === plan.department || m.id === plan.lead_member_id;

/** Tick a step: admins, the step's owning department, and for the running department's steps also the lead. */
export function canTick(m: Member, plan: Pick<Plan, "department" | "lead_member_id">, step: StepDef): boolean {
  if (m.role === "admin") return true;
  const owner = ownerOf(step, plan);
  if ((m.department ?? "") === owner) return true;
  return step.owner === "plan" && m.id === plan.lead_member_id;
}

export function readLead(raw: string | null | undefined): Record<Level, number> {
  try {
    const v = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const n = (k: Level) => (Number.isInteger(v[k]) && (v[k] as number) >= 0 && (v[k] as number) <= 120 ? (v[k] as number) : DEFAULT_SL_LEAD[k]);
    return { 1: n(1), 2: n(2), 3: n(3) };
  } catch {
    return { ...DEFAULT_SL_LEAD };
  }
}

/** Today in Philadelphia as YYYY-MM-DD. */
export const today = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
