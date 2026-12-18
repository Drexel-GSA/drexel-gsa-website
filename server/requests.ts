import { HttpError } from "./http.ts";
import { cents, date, email, int, oneOf, str } from "./validate.ts";

export const REQUEST_KINDS = ["cosponsor", "feedback"] as const;
export const REQUEST_STATUSES = ["new", "triage", "approved", "declined", "done"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

export type NewRequest = {
  kind: RequestKind;
  org_name: string | null;
  contact_name: string | null;
  contact_email: string | null;
  event_title: string | null;
  event_date: string | null;
  expected_attendance: number | null;
  funding_requested_cents: number | null;
  details: string;
};

/** Validates a submission from the public form. `today` is the Eastern calendar day "YYYY-MM-DD". */
export function parsePublicRequest(body: Record<string, unknown>, today: string): NewRequest {
  const kind = oneOf(body, "kind", REQUEST_KINDS, true)!;
  if (kind === "feedback") {
    return {
      kind,
      org_name: null,
      contact_name: str(body, "contact_name", { max: 100 }),
      contact_email: email(body, "contact_email"),
      event_title: null,
      event_date: null,
      expected_attendance: null,
      funding_requested_cents: null,
      details: str(body, "details", { max: 4000, min: 10, required: true })!,
    };
  }
  const eventDate = date(body, "event_date", true)!;
  if (eventDate < today) throw new HttpError(400, "Event date must be today or later.");
  return {
    kind,
    org_name: str(body, "org_name", { max: 150, required: true }),
    contact_name: str(body, "contact_name", { max: 100, required: true }),
    contact_email: email(body, "contact_email", true),
    event_title: str(body, "event_title", { max: 150, required: true }),
    event_date: eventDate,
    expected_attendance: int(body, "expected_attendance", { min: 1, max: 20_000 }),
    funding_requested_cents: cents(body, "funding_requested", 50_000),
    details: str(body, "details", { max: 4000, min: 20, required: true })!,
  };
}

/** Today's calendar day in Philadelphia. */
export function easternToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
}

