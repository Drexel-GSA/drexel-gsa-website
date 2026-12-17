/** Browser client for the board portal API (functions/api/portal). Same origin; Cloudflare Access adds the sign-in. */

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/portal${path}`, {
    method: init.method ?? "GET",
    headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status}).`);
  return data as T;
}

export type Role = "admin" | "officer";
export type Me = { id: number; email: string; name: string; role: Role; department: string | null; title: string | null };

export type Member = Me & { active: number; offboarded_at: string | null };
export type Grant = {
  id: number;
  member_id: number;
  member_name: string;
  member_email: string;
  member_active: number;
  system: string;
  level: string | null;
  notes: string | null;
  granted_at: string;
  granted_by: string;
  revoked_at: string | null;
  revoked_by: string | null;
};
export type RequestStatus = "new" | "triage" | "approved" | "declined" | "done";
export type GsaRequest = {
  id: number;
  kind: "cosponsor" | "feedback";
  status: RequestStatus;
  org_name: string | null;
  contact_name: string | null;
  contact_email: string | null;
  event_title: string | null;
  event_date: string | null;
  expected_attendance: number | null;
  funding_requested_cents: number | null;
  funding_approved_cents: number | null;
  details: string;
  owner_email: string | null;
  decision_note: string | null;
  created_at: string;
  updated_at: string;
};
export type Report = {
  id: number;
  department: string;
  period: string;
  summary: string;
  wins: string | null;
  blockers: string | null;
  events_held: number | null;
  attendance: number | null;
  spend_cents: number | null;
  submitted_by: string;
  updated_at: string;
};
export type Rollup = { period: string; submitted: string[]; missing: string[]; totals: { events_held: number; attendance: number; spend_cents: number }; markdown: string };
export type Module = { id: number; slug: string; title: string; description: string | null; url: string | null; required: number };
export type Deadline = {
  id: number;
  title: string;
  category: "finance" | "events" | "governance" | "comms" | "other";
  due_on: string;
  owner_email: string | null;
  notes: string | null;
  done_at: string | null;
  done_by: string | null;
  created_by: string;
};
export type AuditEntry = { id: number; at: string; actor_email: string; action: string; entity: string; entity_id: number | null; detail: string | null };

export const ref = (id: number) => `GSA-${String(id).padStart(5, "0")}`;
export const dollars = (c: number | null | undefined) =>
  c == null ? "—" : `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const when = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
    : "—";
export const day = (ymd: string | null | undefined) =>
  ymd ? new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(new Date(`${ymd}T00:00:00Z`)) : "—";
export const easternToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
export const thisMonth = () => easternToday().slice(0, 7);
