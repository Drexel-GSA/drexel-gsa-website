/**
 * Funding reviews (Academic Affairs): the GSA Graduate Student Domestic Travel Subsidy Award and the Health Insurance
 * Deductible Subsidy. The Office of Graduate Studies runs both in InfoReady; GSA reviewers review and recommend. The
 * portal keeps no student names: only the InfoReady number and anonymous details for the totals and the infographic.
 * Shared by the browser and the server. Money is whole cents.
 */

export const PROGRAMS = [
  {
    key: "travel",
    label: "Travel subsidy",
    full: "GSA Graduate Student Domestic Travel Subsidy Award",
    url: "https://drexel.edu/graduatecollege/research-funding/travelsubsidy/",
    about: "Up to $800 a student each fiscal year for an oral research presentation at a U.S. meeting. Rolling review in InfoReady; at least one GSA review is needed by the posted deadline, or Graduate Studies decides without GSA.",
    rubric: true,
  },
  {
    key: "health",
    label: "Health deductible subsidy",
    full: "Health Insurance Deductible Subsidy Program",
    url: "https://drexel.edu/graduatecollege/research-funding/deductible-subsidy/",
    about: "Reimburses deductible payments for full-time quarter-program students on Drexel's UnitedHealthcare student plan, up to the cap, while funds last. Rolling, with Graduate Studies and Student Life.",
    rubric: false,
  },
] as const;
export type Program = (typeof PROGRAMS)[number]["key"];
export const isProgram = (v: unknown): v is Program => PROGRAMS.some((p) => p.key === v);
export const programOf = (k: string) => PROGRAMS.find((p) => p.key === k) ?? PROGRAMS[0];

export const AWARD_STATUSES = [
  { key: "review", label: "Waiting for review" },
  { key: "reviewed", label: "Reviewed" },
  { key: "awarded", label: "Awarded" },
  { key: "denied", label: "Denied" },
  { key: "withdrawn", label: "Withdrawn" },
] as const;
export type AwardStatus = (typeof AWARD_STATUSES)[number]["key"];
export const isAwardStatus = (v: unknown): v is AwardStatus => AWARD_STATUSES.some((s) => s.key === v);

/** The travel subsidy rubric (FY26), 30 points. */
export const RUBRIC = [
  { key: "materials", label: "Quality and accuracy of materials", max: 5 },
  { key: "expenses", label: "Reasonable estimated travel expenses", max: 5 },
  { key: "meeting", label: "Type and size of meeting; Drexel's reputation", max: 5 },
  { key: "outcome", label: "Potential outcome for the student", max: 5 },
  { key: "need", label: "Demonstrated financial need", max: 10 },
] as const;
export type Scores = Partial<Record<(typeof RUBRIC)[number]["key"], number>>;
export const RUBRIC_MAX = RUBRIC.reduce((n, r) => n + r.max, 0);

/** Scores out of their maxima, or an error message. */
export function checkScores(s: unknown): Scores | string {
  if (s == null) return {};
  if (typeof s !== "object" || Array.isArray(s)) return "Scores must be a set of numbers.";
  const out: Scores = {};
  for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
    const r = RUBRIC.find((x) => x.key === k);
    if (!r) return `Unknown score: ${k}.`;
    if (v === null || v === "") continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > r.max) return `${r.label} is scored 1 to ${r.max}.`;
    out[r.key] = n;
  }
  return out;
}
export const scoreTotal = (s: Scores | null | undefined) => {
  const v = Object.values(s ?? {});
  return v.length ? v.reduce((n, x) => n + (x ?? 0), 0) : null;
};

export const LEVELS = ["Master's", "Doctoral"] as const;
/** Suggestions only: people can type any college or school. */
export const COLLEGES = [
  "Antoinette Westphal College of Media Arts & Design",
  "Bennett S. LeBow College of Business",
  "Charles D. Close School of Entrepreneurship",
  "College of Arts and Sciences",
  "College of Computing & Informatics",
  "College of Engineering",
  "College of Nursing and Health Professions",
  "Dornsife School of Public Health",
  "Goodwin College of Professional Studies",
  "School of Biomedical Engineering, Science and Health Systems",
  "School of Education",
] as const;

export type Award = {
  id: number;
  program: string;
  year_label: string;
  status: AwardStatus;
  reviewer_id: number | null;
  review_due: string | null;
  recommended_cents: number | null;
  amount_cents: number | null;
};

/** One program's year: what's awarded, what reviewers have recommended but Graduate Studies hasn't decided, and what's left. */
export function programTotals(awards: Award[], program: string, year: string, allocation: number, cap: number) {
  const mine = awards.filter((a) => a.program === program && a.year_label === year);
  const awarded = mine.filter((a) => a.status === "awarded");
  const awardedCents = awarded.reduce((n, a) => n + (a.amount_cents ?? 0), 0);
  const pending = mine.filter((a) => a.status === "review" || a.status === "reviewed");
  const likely = pending.reduce((n, a) => n + (a.status === "reviewed" ? (a.recommended_cents ?? 0) : 0), 0);
  const left = allocation - awardedCents;
  return {
    applications: mine.length,
    students: awarded.length,
    awarded: awardedCents,
    pending: pending.length,
    likely,
    left,
    /** Full awards the money left still covers, after what reviewers recommended. */
    fullAwardsLeft: cap > 0 ? Math.max(0, Math.floor((left - likely) / cap)) : 0,
    average: awarded.length ? Math.round(awardedCents / awarded.length) : 0,
    denied: mine.filter((a) => a.status === "denied").length,
  };
}

/**
 * Who reviews the next application: the person on the rota with the fewest reviews still open, and among them the one
 * given a review longest ago (or never). Null when the rota is empty.
 */
export function nextReviewer(rota: number[], awards: Pick<Award, "reviewer_id" | "status">[], lastAssigned: Record<number, string | undefined> = {}) {
  if (!rota.length) return null;
  const open = (id: number) => awards.filter((a) => a.reviewer_id === id && a.status === "review").length;
  return [...rota].sort((a, b) => open(a) - open(b) || (lastAssigned[a] ?? "").localeCompare(lastAssigned[b] ?? "") || rota.indexOf(a) - rota.indexOf(b))[0];
}

/** Review deadlines: overdue, due within two days, or fine. */
export function dueState(due: string | null, today: string) {
  if (!due) return "none" as const;
  if (due < today) return "late" as const;
  const soon = new Date(`${today}T12:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 2);
  return due <= soon.toISOString().slice(0, 10) ? ("soon" as const) : ("ok" as const);
}
