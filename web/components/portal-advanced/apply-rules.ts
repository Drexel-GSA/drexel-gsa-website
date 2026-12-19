/**
 * Joining the board: the application questions, the interview questions and the scoring rubric (Appendix A of the
 * Board Participation Plan), the stages an application goes through, and the interview invitation.
 * Shared by the public apply page, the portal and the server.
 */

export const APPLY_DEPARTMENTS = ["Academic Affairs", "Student Life", "Student Governance", "Finance", "Communications", "Executive", "Not sure yet"] as const;
export const ROLE_INTERESTS = [
  { key: "leadership", label: "A leadership role (a chair or VP seat)" },
  { key: "project", label: "Supporting a project or committee" },
  { key: "volunteer", label: "Volunteering at events" },
] as const;
export const HOURS = ["Up to 3 hours a week", "3 to 5 hours a week", "5 to 8 hours a week", "More than 8 hours a week"] as const;

/** The open questions, in the order the form asks them. */
export const QUESTIONS = [
  { key: "why", label: "Why do you want to serve on GSA?", max: 2000 },
  { key: "skills", label: "What skills or experience would you bring?", max: 2000 },
  { key: "schedule", label: "Do you expect co-op, travel, or a schedule change in the next two terms?", max: 1000 },
  { key: "issue", label: "What graduate student issue or opportunity matters most to you?", max: 2000 },
] as const;
export type AnswerKey = (typeof QUESTIONS)[number]["key"] | "hours";

export const INTERVIEW_QUESTIONS = [
  "Tell us about a commitment you kept when your schedule got difficult.",
  "How do you let a team know when you are behind or cannot attend?",
  "What would you want to accomplish in your first 30 days?",
  "How would you hand off your work if you had to step back?",
  "What questions do you have for us?",
];

export const RUBRIC = [
  { key: "reliability", label: "Reliability", hint: "Concrete examples of following through", critical: true },
  { key: "communication", label: "Communication", hint: "Clear, timely, and honest about limits", critical: false },
  { key: "time", label: "Time commitment", hint: "Realistic hours, with schedule and co-op considered", critical: true },
  { key: "fit", label: "Role fit", hint: "Skills and interests match the department’s work", critical: false },
  { key: "motivation", label: "Service motivation", hint: "Interest in helping graduate students, not only a resume line", critical: false },
  { key: "process", label: "Process", hint: "Willing to use forms, trackers, and handoffs", critical: false },
] as const;
export type Scores = Partial<Record<(typeof RUBRIC)[number]["key"], 1 | 2 | 3>>;
export const SCORE_LABELS = { 1: "Concern", 2: "Meets", 3: "Strong" } as const;

export function readScores(v: unknown): Scores {
  const out: Scores = {};
  if (!v || typeof v !== "object") return out;
  for (const r of RUBRIC) {
    const n = (v as Record<string, unknown>)[r.key];
    if (n === 1 || n === 2 || n === 3) out[r.key] = n;
  }
  return out;
}
export const rubricTotal = (s: Scores) => RUBRIC.reduce((n, r) => n + (s[r.key] ?? 0), 0);
export const rubricDone = (s: Scores) => RUBRIC.every((r) => s[r.key]);
/** 12 or more of 18, with no 1 in reliability or time commitment, is a strong basis for a nomination. */
export function strongBasis(s: Scores): boolean | null {
  if (!rubricDone(s)) return null;
  return rubricTotal(s) >= 12 && RUBRIC.every((r) => !r.critical || s[r.key] !== 1);
}

export const APP_STATUSES = [
  { key: "new", label: "New" },
  { key: "invited", label: "Invited to interview" },
  { key: "interviewed", label: "Interviewed" },
  { key: "nominated", label: "Being voted on" },
  { key: "accepted", label: "Joined the board" },
  { key: "declined", label: "Not this time" },
  { key: "withdrawn", label: "Withdrew" },
] as const;
export type AppStatus = (typeof APP_STATUSES)[number]["key"];
export const statusLabel = (s: string) => APP_STATUSES.find((x) => x.key === s)?.label ?? s;
/** Stages an admin can set by hand. Nominated and accepted come from a vote. */
export const MANUAL_STATUSES: AppStatus[] = ["new", "invited", "interviewed", "declined", "withdrawn"];
export const DECIDED: AppStatus[] = ["accepted", "declined", "withdrawn"];
/** Answers, notes, scores and the resume are deleted this many days after a decision. */
export const RETENTION_DAYS = 30;
export const RESUME_MAX = 5 * 1024 * 1024;

export type ApplicationInput = {
  name: string;
  email: string;
  program: string | null;
  department: string;
  second_choice: string | null;
  role_interest: string;
  answers: Record<AnswerKey, string>;
  eligible_confirmed: boolean;
};

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");
export const isDrexelEmail = (e: string) => /^[^\s@]{1,64}@drexel\.edu$/i.test(e);

/** Checks what someone sent from the apply page. Throws an Error with a message for the person. */
export function parseApplication(body: Record<string, unknown>): ApplicationInput {
  const name = text(body.name, 100);
  const email = text(body.email, 254).toLowerCase();
  if (name.length < 2) throw new Error("Please give your name.");
  if (!isDrexelEmail(email)) throw new Error("Please use your Drexel email address (ending in @drexel.edu).");
  const department = text(body.department, 60);
  if (!APPLY_DEPARTMENTS.includes(department as (typeof APPLY_DEPARTMENTS)[number])) throw new Error("Choose the department that interests you most.");
  const second = text(body.second_choice, 60);
  if (second && !APPLY_DEPARTMENTS.includes(second as (typeof APPLY_DEPARTMENTS)[number])) throw new Error("Choose a second department from the list, or leave it blank.");
  const role = text(body.role_interest, 20);
  if (!ROLE_INTERESTS.some((r) => r.key === role)) throw new Error("Tell us whether you'd like a leadership role, project support or volunteering.");
  const hours = text(body.hours, 40);
  if (!HOURS.includes(hours as (typeof HOURS)[number])) throw new Error("Choose how many hours a week you can commit.");
  const answers = { hours } as Record<AnswerKey, string>;
  for (const q of QUESTIONS) {
    answers[q.key] = text(body[q.key], q.max);
    if (q.key !== "schedule" && answers[q.key].length < 10) throw new Error(`Please answer: ${q.label}`);
  }
  const eligible = body.eligible_confirmed === true || body.eligible_confirmed === "on" || body.eligible_confirmed === "true";
  return { name, email, program: text(body.program, 120) || null, department, second_choice: second && second !== department ? second : null, role_interest: role, answers, eligible_confirmed: eligible };
}

/** The interview invitation, to copy into an email from the GSA account. */
export function interviewInvite(a: { name: string; department: string | null }, o: { when: string; where: string; from: string }) {
  const first = a.name.split(/\s+/)[0];
  return {
    subject: "Your GSA board application: interview",
    body: [
      `Hi ${first},`,
      "",
      `Thank you for applying to join the Graduate Student Association${a.department && a.department !== "Not sure yet" ? ` (${a.department})` : ""}. We'd like to meet you for a short conversation, about 20 minutes.`,
      "",
      `When: ${o.when || "[suggest two or three times]"}`,
      `Where: ${o.where || "[room or video link]"}`,
      "",
      "We'll ask about how you work with a team and what you'd like to do in your first month. There's nothing to prepare. Reply to this email if the time doesn't work and we'll find another.",
      "",
      "Best,",
      o.from || "The GSA Executive Board",
    ].join("\n"),
  };
}
