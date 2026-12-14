/** Registration state of one event date at a given time. Pure, so it runs at build time and in the browser. */
export type RegistrationState =
  | { kind: "none" }
  | { kind: "sold-out" }
  | { kind: "opens"; at: string }
  | { kind: "open"; closes: string | null; closingSoon: boolean }
  | { kind: "closed" };

export type RegistrationInput = {
  startsAt?: string | null;
  endsAt?: string | null;
  status?: string | null;
  registrationUrl?: string | null;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
  soldOut?: boolean | null;
  previousStartsAt?: string | null;
};

const t = (s?: string | null) => (s ? Date.parse(s) : NaN);

/** True once the event (or this date) has ended. Undated events never become past. */
export function isPastAt(e: Pick<RegistrationInput, "startsAt" | "endsAt">, now: number) {
  const end = t(e.endsAt ?? e.startsAt);
  return Number.isFinite(end) && end < now;
}

export function registrationState(e: RegistrationInput, now: number): RegistrationState {
  const off = e.status === "canceled" || (e.status === "postponed" && !e.previousStartsAt);
  if (off || isPastAt(e, now) || !e.registrationUrl) return { kind: "none" };
  if (e.soldOut) return { kind: "sold-out" };
  const opens = t(e.registrationOpensAt);
  if (Number.isFinite(opens) && opens > now) return { kind: "opens", at: e.registrationOpensAt! };
  const closes = t(e.registrationClosesAt);
  if (Number.isFinite(closes) && closes <= now) return { kind: "closed" };
  const closingSoon = Number.isFinite(closes) && closes - now < 3 * 24 * 60 * 60 * 1000;
  return { kind: "open", closes: e.registrationClosesAt ?? null, closingSoon };
}

const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const fmtDay = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

/** Short label for chips and buttons, or null when there is nothing to say. */
export function registrationLabel(s: RegistrationState, long = false): string | null {
  switch (s.kind) {
    case "sold-out":
      return "Sold out";
    case "opens":
      return `Registration opens ${long ? fmt.format(Date.parse(s.at)) : fmtDay.format(Date.parse(s.at))}`;
    case "closed":
      return "Registration closed";
    case "open":
      return s.closingSoon && s.closes ? `Registration closes ${long ? fmt.format(Date.parse(s.closes)) : fmtDay.format(Date.parse(s.closes))}` : long ? "Registration open" : null;
    default:
      return null;
  }
}
