/**
 * Votes on board motions: what kinds there are, how each is decided, and the line for the minutes.
 * Defaults follow the constitution: appointments §4.4, removals §7.2–7.4, advisors §3.8, ties §3.10.
 * Shared by the browser and the server.
 */

export const RULES = [
  { key: "majority", label: "Simple majority", hint: "More yes than no, with at least half the board voting." },
  { key: "board_majority", label: "Majority of the board", hint: "Yes from more than half of everyone who can vote." },
  { key: "two_thirds", label: "Two-thirds", hint: "At least two-thirds of the yes and no votes are yes, with at least half the board voting." },
  { key: "unanimous", label: "Unanimous", hint: "Everyone who can vote says yes." },
] as const;
export type Rule = (typeof RULES)[number]["key"];
export const isRule = (v: unknown): v is Rule => RULES.some((r) => r.key === v);

export const MOTION_KINDS = [
  { key: "appointment", label: "Appoint someone", rule: "board_majority", secret: true, ref: "4.4", hint: "Filling a seat. §4.4: approved by a majority of the Executive Board. If it passes, the person is added to the roster." },
  { key: "removal", label: "Remove someone", rule: "board_majority", secret: true, ref: "7.2", hint: "§7.2–7.4: the petition is heard at a weekly meeting, then a secret ballot. Open this in the meeting and close it before the meeting ends. The person in question doesn't vote." },
  { key: "advisor", label: "Approve an advisor", rule: "unanimous", secret: false, ref: "3.8", hint: "§3.8: advisor positions need the unanimous approval of the Executive Board." },
  { key: "amendment", label: "Amend the constitution or bylaws", rule: "two_thirds", secret: false, ref: null, hint: "Link the sections it changes and give the new wording in the details." },
  { key: "budget", label: "Approve a budget or spending", rule: "majority", secret: false, ref: null, hint: "Give the amount, what it's for, and the account it comes from." },
  { key: "other", label: "Something else", rule: "majority", secret: false, ref: null, hint: "" },
] as const;
export type MotionKind = (typeof MOTION_KINDS)[number]["key"];
export const isMotionKind = (v: unknown): v is MotionKind => MOTION_KINDS.some((k) => k.key === v);
export const kindOf = (key: string) => MOTION_KINDS.find((k) => k.key === key) ?? MOTION_KINDS[MOTION_KINDS.length - 1];
/** Votes about a person are secret ballots; the rest are recorded. */
export const secretByDefault = (kind: string) => kind === "appointment" || kind === "removal";

export const CHOICES = [
  { key: "yes", label: "Yes" },
  { key: "no", label: "No" },
  { key: "abstain", label: "Abstain" },
] as const;
export type Choice = (typeof CHOICES)[number]["key"];
export const isChoice = (v: unknown): v is Choice => CHOICES.some((c) => c.key === v);

export type Tally = { yes: number; no: number; abstain: number };
export type Outcome = { result: "passed" | "failed" | "tie"; reason: string };

const half = (n: number) => Math.floor(n / 2) + 1;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How a closed motion came out. A tie (as many yes as no) goes to the Advisory Board (§3.10). */
export function outcome(rule: Rule, t: Tally, eligible: number): Outcome {
  const cast = t.yes + t.no + t.abstain;
  const quorum = cast * 2 >= eligible;
  const needQuorum = `Not enough votes: ${plural(cast, "person", "people")} voted, and at least half the board (${Math.ceil(eligible / 2)} of ${eligible}) must.`;
  const tie = t.yes > 0 && t.yes === t.no;
  switch (rule) {
    case "board_majority":
      if (t.yes * 2 > eligible) return { result: "passed", reason: `${t.yes} of ${eligible} voted yes: more than half the board.` };
      if (tie) return { result: "tie", reason: `Tied ${t.yes}–${t.no}. The Advisory Board breaks the tie (§3.10).` };
      return { result: "failed", reason: `${t.yes} of ${eligible} voted yes; it needed ${half(eligible)}.` };
    case "majority":
      if (!quorum) return { result: "failed", reason: needQuorum };
      if (tie) return { result: "tie", reason: `Tied ${t.yes}–${t.no}. The Advisory Board breaks the tie (§3.10).` };
      return t.yes > t.no ? { result: "passed", reason: `More yes than no (${t.yes}–${t.no}).` } : { result: "failed", reason: `More no than yes (${t.no}–${t.yes}).` };
    case "two_thirds":
      if (!quorum) return { result: "failed", reason: needQuorum };
      return t.yes > 0 && t.yes * 3 >= (t.yes + t.no) * 2
        ? { result: "passed", reason: `${t.yes} of ${t.yes + t.no} yes-or-no votes were yes: at least two-thirds.` }
        : { result: "failed", reason: `${t.yes} of ${t.yes + t.no} yes-or-no votes were yes; it needed two-thirds.` };
    case "unanimous":
      return t.yes === eligible && eligible > 0
        ? { result: "passed", reason: `All ${eligible} voted yes.` }
        : { result: "failed", reason: `Not unanimous: ${t.yes} of ${eligible} voted yes.` };
  }
}

/** Whether a motion can close before its deadline: everyone has voted. */
export const everyoneVoted = (cast: number, eligible: number) => eligible > 0 && cast >= eligible;

/** The default deadline: 48 hours after opening, as an ISO time. */
export const defaultClose = (now = new Date()) => new Date(now.getTime() + 48 * 3600_000).toISOString();

/** One line for the minutes. */
export function minutesLine(m: { title: string; refs?: string | null; secret: boolean; rule: Rule }, t: Tally, eligible: number, final: { result: string; tiebreak?: string | null }) {
  const cast = t.yes + t.no + t.abstain;
  const refs = (m.refs ?? "").split(",").map((r) => r.trim().split("/").pop()).filter(Boolean);
  const verdict = final.result === "tie" ? `Tied; the Advisory Board ${final.tiebreak === "passed" ? "broke the tie in favour: passed" : final.tiebreak === "failed" ? "broke the tie against: failed" : "has yet to break the tie"}` : final.result === "passed" ? "Passed" : final.result === "failed" ? "Failed" : "Withdrawn";
  const rule = RULES.find((r) => r.key === m.rule)!.label.toLowerCase();
  return `Motion: ${m.title}${refs.length ? ` (${refs.map((r) => `§${r}`).join(", ")})` : ""}. ${verdict}, ${t.yes}–${t.no}${t.abstain ? ` with ${t.abstain} abstaining` : ""}; ${cast} of ${eligible} voted; ${rule}; ${m.secret ? "secret ballot" : "recorded vote"}.`;
}

/** How long until a deadline, in words: "2 days", "5 hours", "40 minutes", or "closed". */
export function timeLeft(closesAt: string, now = Date.now()) {
  const ms = Date.parse(closesAt) - now;
  if (ms <= 0) return "closed";
  const h = ms / 3600_000;
  if (h >= 48) return plural(Math.floor(h / 24), "day");
  if (h >= 1) return plural(Math.floor(h), "hour");
  return plural(Math.max(1, Math.floor(ms / 60_000)), "minute");
}
