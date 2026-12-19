/** Browser client for the board portal API (functions/api/portal). Same origin; Cloudflare Access adds the sign-in. */

import type { Profile } from "./profile-fields";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** How long to wait between tries while the portal can't be reached: about 20 seconds in all. */
const RETRY_MS = [500, 1000, 2000, 3000, 4000, 5000, 5000];
let reconnecting = 0;
/** Tells the page whether any request is waiting for the portal to come back ("portal:connection"). */
function waiting(delta: 1 | -1) {
  reconnecting = Math.max(0, reconnecting + delta);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("portal:connection", { detail: { reconnecting: reconnecting > 0 } }));
}

/**
 * Calls the portal API. If the portal can't be reached for a moment (it's restarting, or the network dropped), it tries
 * again for about 20 seconds before giving up. A request that never arrived is safe to send again; a "busy" answer is
 * only retried for reads, so a save is never made twice.
 */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? "GET";
  let res: Response | null = null;
  let held = false;
  try {
    for (let attempt = 0; ; attempt++) {
      res = await fetch(`/api/portal${/^\/(status|finance|awards|calendar|deadlines|checklists|training|library|motions|applications|advisors|office|tools|me|members)(?:\/|\?|$)/.test(path) ? "/advanced" : ""}${path}`, {
        method,
        headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        credentials: "same-origin",
        cache: "no-store",
      }).catch(() => null);
      const retry = method === "GET" && (!res || [502, 503, 504].includes(res.status));
      if (!retry || attempt >= RETRY_MS.length) break;
      if (!held) {
        held = true;
        waiting(1);
      }
      await new Promise((r) => setTimeout(r, RETRY_MS[attempt]));
    }
  } finally {
    if (held) waiting(-1);
  }
  if (!res) throw new ApiError(0, "The portal can't be reached. Check your connection, then try again.");
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status}).`);
  return data as T;
}

/** Sends a file as it is. */
export async function upload(memberId: number, kind: "photo" | "resume" | "fun", file: Blob, name = ""): Promise<{ version: string }> {
  const res = await fetch(`/api/portal/members/${memberId}/files/${kind}`, { method: "PUT", body: file, headers: { "content-type": file.type || "application/octet-stream", "x-file-name": encodeURIComponent(name) }, credentials: "same-origin" });
  const data = (await res.json().catch(() => null)) as { version: string; error?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `The file couldn't be saved (${res.status}).`);
  return data!;
}

/** Turns a photo upright, shrinks it to 1200 pixels and saves it as JPG, so any phone picture fits. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!image) throw new Error("That photo couldn't be opened. Use a JPG or PNG.");
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs would otherwise turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("That photo couldn't be saved."))), "image/jpeg", 0.86));
}

export const photoUrl = (p: { id: number; photo: string | null }) => (p.photo ? `/api/portal/members/${p.id}/files/photo?v=${p.photo}` : null);

export type Role = "admin" | "officer";
/** `photo` is the saved headshot's version, or null when there isn't one. */
export type Me = { id: number; email: string; name: string; role: Role; department: string | null; title: string | null; photo: string | null; tools?: { finance?: "none" | "see" | "record" | "manage" } };

export type Member = Me & { active: number; offboarded_at: string | null; fun: string | null; trained?: boolean | null } & Pick<Profile, "college" | "level" | "graduation" | "fun_fact">;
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
export type Module = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  url: string | null;
  required: number;
  sort?: number;
  departments?: string | null;
  due_on?: string | null;
  /** Due this many days after a person joins (takes the place of due_on for them). */
  due_days?: number | null;
  /** When it is due for the signed-in member. */
  my_due?: string | null;
  category?: string | null;
  minutes?: number | null;
  version?: number;
  /** False while only admins can see it. */
  published?: boolean;
  unpublished_changes?: boolean;
  /** Whether it has a lesson to work through, and how many quiz questions. */
  lesson?: boolean;
  quiz?: number;
  for_me?: boolean;
  /** A lesson file used as the cover picture. */
  cover?: number | null;
};
export type Deadline = {
  id: number;
  title: string;
  category: "finance" | "events" | "governance" | "comms" | "other";
  due_on: string;
  department: string | null;
  owner_email: string | null;
  notes: string | null;
  done_at: string | null;
  done_by: string | null;
  created_by: string;
  kind?: "event" | "task" | "deadline" | "meeting" | "holiday";
  stage?: string | null;
  /** Tasks only. */
  status?: "todo" | "doing" | "done" | null;
  assignees?: { id: number; name: string; email: string }[];
  /** Whether the signed-in member may change a task's status (they're assigned to it). */
  can_status?: boolean;
  start_time?: string | null;
  location?: string | null;
  /** Whether the signed-in member's calendar level lets them change it. */
  can?: boolean;
};
/** Starting list from the Department Map and the constitution. Rosters may use other names too. */
export const DEPARTMENTS = ["Executive", "Academic Affairs", "Student Life", "Student Governance", "Finance", "Communications"];
export type TrainingData = {
  modules: Module[];
  completed: { module_id: number; completed_at: string }[];
  matrix: { members: { id: number; name: string; department: string | null }[]; completions: { member_id: number; module_id: number }[] } | null;
  /** Whether lesson files can be uploaded (R2 is set up). */
  files?: boolean;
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
