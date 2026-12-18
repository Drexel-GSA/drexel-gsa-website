/**
 * What the portal may write to the public website (Sanity), and the checks before it does.
 * Only fields listed here can be changed from the portal. Everything else on a document is kept as it is.
 */
import { HttpError } from "./http.ts";

type Body = Record<string, unknown>;

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function text(v: unknown, field: string, max: number): string | null {
  if (v === undefined || v === null || (typeof v === "string" && !v.trim())) return null;
  if (typeof v !== "string") throw new HttpError(400, `${field} must be text.`);
  const s = v.trim();
  if (CONTROL.test(s)) throw new HttpError(400, `${field} contains invalid characters.`);
  if (s.length > max) throw new HttpError(400, `${field} must be ${max} characters or fewer.`);
  return s;
}

function bool(v: unknown): boolean | null {
  return v === undefined || v === null ? null : v === true;
}

function choice<T extends string>(v: unknown, field: string, options: readonly T[]): T | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || !options.includes(v as T)) throw new HttpError(400, `${field} must be one of: ${options.join(", ")}.`);
  return v as T;
}

function when(v: unknown, field: string): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || Number.isNaN(Date.parse(v))) throw new HttpError(400, `${field} must be a date and time.`);
  return new Date(v).toISOString();
}

export function httpsUrl(v: unknown, field: string): string | null {
  const s = text(v, field, 500);
  if (s === null) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new HttpError(400, `${field} must be a full link starting with https://.`);
  }
  if (u.protocol !== "https:" || u.username || u.password) throw new HttpError(400, `${field} must be a full link starting with https://.`);
  return u.toString();
}

export const EVENT_STATUS = ["scheduled", "rescheduled", "postponed", "canceled"] as const;
export const EVENT_CATEGORY = ["Academic", "Advocacy", "Community", "Trip", "Wellness", "Other"] as const;
export const MODALITY = ["In person", "Virtual", "Hybrid"] as const;

export type ImageRef = { _type: "publicImage"; asset: { _type: "reference"; _ref: string }; alt: string; credit?: string };

export function imageRef(v: unknown, field = "Image"): ImageRef | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object") throw new HttpError(400, `${field} is not valid.`);
  const o = v as Body;
  const asset = typeof o.assetId === "string" ? o.assetId : "";
  if (!/^image-[A-Za-z0-9]+-\d+x\d+-(jpg|png|webp)$/.test(asset)) throw new HttpError(400, `${field} must be an uploaded photo.`);
  const alt = text(o.alt, `${field} description`, 180);
  if (!alt || alt.length < 5) throw new HttpError(400, `${field} needs a description (5 to 180 characters) for screen readers.`);
  const credit = text(o.credit, `${field} credit`, 150);
  return { _type: "publicImage", asset: { _type: "reference", _ref: asset }, alt, ...(credit ? { credit } : {}) };
}

const key = (v: unknown, i: number) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : `d${Date.now().toString(36)}${i}`);

/** The event fields the portal may set, checked. `null` clears a field. */
export function eventFields(body: Body) {
  const dates = body.dates === undefined ? undefined : Array.isArray(body.dates) ? body.dates : null;
  if (dates === null) throw new HttpError(400, "Dates must be a list.");
  if (dates && dates.length > 60) throw new HttpError(400, "An event can have up to 60 dates.");
  return {
    title: text(body.title, "Event name", 120),
    summary: text(body.summary, "Summary", 500),
    category: choice(body.category, "Category", EVENT_CATEGORY),
    department: text(body.department, "Organized by", 120),
    status: choice(body.status, "Status", EVENT_STATUS),
    previousStartsAt: when(body.previousStartsAt, "Original date"),
    dateTentative: bool(body.dateTentative),
    startsAt: when(body.startsAt, "Start"),
    endsAt: when(body.endsAt, "End"),
    modality: choice(body.modality, "Format", MODALITY),
    venue: text(body.venue, "Location", 200),
    onlineDetails: text(body.onlineDetails, "How to join online", 300),
    accessibility: text(body.accessibility, "Accessibility", 600),
    eligibility: text(body.eligibility, "Who can attend", 200),
    cost: text(body.cost, "Price", 80),
    registrationUrl: httpsUrl(body.registrationUrl, "Registration link"),
    soldOut: bool(body.soldOut),
    registrationOpensAt: when(body.registrationOpensAt, "Registration opens"),
    registrationClosesAt: when(body.registrationClosesAt, "Registration closes"),
    image: body.image === undefined ? undefined : imageRef(body.image, "Main image"),
    dates: dates?.map((raw, i) => {
      if (!raw || typeof raw !== "object") throw new HttpError(400, `Date ${i + 1} is not valid.`);
      const d = raw as Body;
      const entry = {
        _key: key(d._key, i),
        _type: "eventDate",
        startsAt: when(d.startsAt, `Date ${i + 1} start`),
        endsAt: when(d.endsAt, `Date ${i + 1} end`),
        status: choice(d.status, `Date ${i + 1} status`, EVENT_STATUS) ?? "scheduled",
        previousStartsAt: when(d.previousStartsAt, `Date ${i + 1} original date`),
        dateTentative: bool(d.dateTentative),
        venue: text(d.venue, `Date ${i + 1} location`, 200),
        note: text(d.note, `Date ${i + 1} note`, 120),
        registrationUrl: httpsUrl(d.registrationUrl, `Date ${i + 1} registration link`),
        soldOut: bool(d.soldOut),
      };
      // Keep each date small: drop empty values instead of storing nulls.
      return Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== null && v !== false)) as typeof entry;
    }),
  };
}

export type EventFields = ReturnType<typeof eventFields>;

/** Applies checked fields onto a document: null removes the field, undefined leaves it alone. */
export function applyFields<T extends Record<string, unknown>>(doc: T, fields: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...doc };
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    if (v === null || v === false) delete out[k];
    else out[k] = v;
  }
  return out as T;
}

/** What still blocks publishing an event, in plain words. Mirrors the Studio rules that matter on the site. */
export function eventProblems(doc: Record<string, unknown>): string[] {
  const p: string[] = [];
  if (!doc.title) p.push("Add an event name.");
  if (!doc.summary) p.push("Add a summary.");
  const slug = (doc.slug as { current?: string } | undefined)?.current;
  if (!slug) p.push("The event has no web address yet.");
  const dates = (doc.dates as { startsAt?: string; endsAt?: string; status?: string }[] | undefined) ?? [];
  const status = doc.status as string | undefined;
  if (dates.length) {
    dates.forEach((d, i) => {
      if (!d.startsAt && d.status !== "canceled" && d.status !== "postponed") p.push(`Date ${i + 1} needs a start time.`);
      if (d.startsAt && d.endsAt && Date.parse(d.endsAt) <= Date.parse(d.startsAt)) p.push(`Date ${i + 1} ends before it starts.`);
    });
  } else {
    if (!doc.startsAt && status !== "canceled" && status !== "postponed") p.push("Add a start date and time.");
    if (doc.startsAt && doc.endsAt && Date.parse(doc.endsAt as string) <= Date.parse(doc.startsAt as string)) p.push("The end is before the start.");
  }
  if ((doc.modality === "In person" || doc.modality === "Hybrid") && !doc.venue && !dates.some((d) => (d as { venue?: string }).venue)) {
    p.push("In-person events need a location.");
  }
  const opens = doc.registrationOpensAt as string | undefined;
  const closes = doc.registrationClosesAt as string | undefined;
  if (opens && closes && Date.parse(closes) <= Date.parse(opens)) p.push("Registration closes before it opens.");
  return p;
}

/** A readable, unique-enough web address from the title and first date. */
export function slugFor(title: string, startsAt?: string | null) {
  const base = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  const day = startsAt ? new Date(startsAt).toISOString().slice(0, 10) : "";
  return [base || "event", day].filter(Boolean).join("-").slice(0, 80);
}

// ---- Board on the About page -----------------------------------------------------------------------

export type SiteProfile = {
  member_id: number;
  name: string;
  show: number;
  position: string | null;
  site_department: string | null;
  bio: string | null;
  headshot_asset: string | null;
  headshot_alt: string | null;
  sort: number;
};

export type BoardMember = {
  _key: string;
  _type?: string;
  name: string;
  role: string;
  department?: string;
  bio?: string;
  headshot?: ImageRef;
};

export const portalKey = (memberId: number) => `portal-${memberId}`;

/**
 * The board list after a sync. People synced from the portal (keys "portal-<id>") are replaced by the
 * current roster; everyone else already on the page (added in Studio) stays where they are, so a first
 * sync with a half-filled roster can't wipe the About page.
 */
export function mergeBoard(existing: BoardMember[], profiles: SiteProfile[]): { members: BoardMember[]; added: string[]; removed: string[]; updated: string[] } {
  const shown = profiles.filter((p) => p.show && p.position).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  const fromPortal = new Map(shown.map((p) => [portalKey(p.member_id), p]));
  const toEntry = (p: SiteProfile): BoardMember => ({
    _key: portalKey(p.member_id),
    _type: "boardMember",
    name: p.name,
    role: p.position!,
    ...(p.site_department ? { department: p.site_department } : {}),
    ...(p.bio ? { bio: p.bio.slice(0, 1500) } : {}),
    ...(p.headshot_asset && p.headshot_alt
      ? { headshot: { _type: "publicImage" as const, asset: { _type: "reference" as const, _ref: p.headshot_asset }, alt: p.headshot_alt } }
      : {}),
  });
  const members: BoardMember[] = [];
  const removed: string[] = [];
  const updated: string[] = [];
  for (const m of existing) {
    if (!m._key.startsWith("portal-")) {
      members.push(m);
      continue;
    }
    const p = fromPortal.get(m._key);
    if (!p) {
      removed.push(m.name);
      continue;
    }
    const next = toEntry(p);
    if (JSON.stringify(next) !== JSON.stringify({ ...m, _type: "boardMember" })) updated.push(p.name);
    members.push(next);
    fromPortal.delete(m._key);
  }
  const added = [...fromPortal.values()].map((p) => p.name);
  members.push(...[...fromPortal.values()].map(toEntry));
  return { members, added, removed, updated };
}
