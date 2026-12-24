/**
 * Everything on the public website that the portal can edit, mirroring the Studio schema
 * (studio/schemaTypes). The server checks every save against this list: a field that isn't here can't be
 * written, and each value is checked by its kind. The portal builds its forms from the same list.
 */
import { HttpError } from "./http.ts";
import { httpsUrl } from "./site.ts";

export type Kind =
  | "string" | "text" | "url" | "email" | "date" | "datetime" | "bool" | "select" | "month"
  | "image" | "images" | "file" | "link" | "links" | "richText" | "ref" | "refs" | "object" | "list" | "tags";

export type FieldSpec = {
  name: string;
  label: string;
  kind: Kind;
  help?: string;
  max?: number;
  min?: number;
  required?: boolean;
  options?: string[] | { value: string; label: string }[];
  /** For ref/refs: the document type it points to, and an optional extra GROQ filter. */
  to?: string;
  filter?: string;
  /** For object and list: the fields inside. */
  fields?: FieldSpec[];
  /** For list: the _type of each item. */
  itemType?: string;
  /** Only shown when another field has this value, e.g. issueMonth only for newsletters. */
  showIf?: { field: string; equals: string | boolean };
  maxItems?: number;
  /** Fields the portal shows but never changes (Studio-managed). */
  readOnly?: boolean;
};

export type Who = "owner" | "officers" | "publishers" | "admins";

export type TypeSpec = {
  /** The section id the portal uses (several sections can share a Sanity type, e.g. posts by kind). */
  id: string;
  type: string;
  label: string;
  one: string;
  /** Fixed document id for single pages (About, Get Involved, Site settings). */
  singleton?: string;
  /** For sections that are a slice of a type (newsletters = posts with kind "newsletter"). */
  fixed?: Record<string, string>;
  titleField: string;
  dateField?: string;
  edit: Who;
  publish: "publishers" | "admins";
  /** Needs a second admin before publishing (constitution). */
  twoAdmins?: boolean;
  fields: FieldSpec[];
};

const STATUS = [
  { value: "scheduled", label: "Scheduled" },
  { value: "rescheduled", label: "Rescheduled" },
  { value: "postponed", label: "Postponed" },
  { value: "canceled", label: "Canceled" },
];

const link: FieldSpec[] = [
  { name: "label", label: "Link text", kind: "string", max: 100, min: 3, required: true, help: "Say where it goes. Avoid \"click here\"." },
  { name: "url", label: "Web address (https://)", kind: "url", required: true },
];

/** Search-result and share-preview overrides, shared by pages, events and the Search & sharing settings. */
export const SEO_PATHS = [
  { value: "/", label: "Home" }, { value: "/events/", label: "Events" }, { value: "/about/", label: "About" }, { value: "/board/", label: "Board" },
  { value: "/get-involved/", label: "Get involved" }, { value: "/alumni/", label: "Alumni" }, { value: "/resources/", label: "Resources" },
  { value: "/organizations/", label: "Organizations" }, { value: "/sponsored-awards/", label: "Sponsored awards" }, { value: "/gallery/", label: "Gallery" },
  { value: "/governance/", label: "Constitution & bylaws" }, { value: "/campus-map/", label: "Campus map" },
  { value: "/privacy/", label: "Privacy" }, { value: "/terms/", label: "Terms" },
];
const seoInner: FieldSpec[] = [
  { name: "title", label: "Title in Google", kind: "string", max: 70, help: "Blue link text in search results. Aim for 50–60 characters. Blank = the page title." },
  { name: "description", label: "Description in Google", kind: "text", max: 170, help: "The grey text under the link. Aim for 120–155 characters. Blank = the page's intro or summary." },
  { name: "image", label: "Share image", kind: "image", help: "Shown when the link is shared (Instagram, LinkedIn, iMessage). Wide, 1200 × 630 works best." },
  { name: "noindex", label: "Hide this page from search engines", kind: "bool" },
];
export const seoField: FieldSpec = { name: "seo", label: "Search & sharing", kind: "object", fields: seoInner, help: "Optional. How this page looks in Google and when shared." };

const seoSettingsFields: FieldSpec[] = [
  { name: "allowIndexing", label: "Show the website in Google and other search engines", kind: "bool", help: "Off until launch. When on, search engines may list every page except the ones you hide." },
  { name: "siteName", label: "Site name", kind: "string", max: 80, required: true, help: "Google shows this above the link, e.g. \"Drexel Graduate Student Association\"." },
  { name: "alternateNames", label: "Other names people search for", kind: "tags", maxItems: 8, help: "e.g. Drexel GSA, GSA Drexel. Helps Google match searches like \"drexel gsa\"." },
  { name: "titleSuffix", label: "Added after every page title", kind: "string", max: 30, help: "e.g. \"| Drexel GSA\" makes \"Events | Drexel GSA\"." },
  {
    name: "home", label: "Home page in Google", kind: "object",
    help: "What people see when they search \"drexel gsa\".",
    fields: [
      { name: "title", label: "Title", kind: "string", max: 70, help: "e.g. \"Drexel Graduate Student Association (GSA) | Drexel University\"" },
      { name: "description", label: "Description", kind: "text", max: 170, help: "120–155 characters. Say who you are and what people can do here." },
    ],
  },
  { name: "defaultDescription", label: "Default description", kind: "text", max: 170, help: "Used for any page without its own description." },
  { name: "shareImage", label: "Default share image", kind: "image", help: "1200 × 630. Used when a page has no image of its own." },
  {
    name: "pages", label: "Other pages", kind: "list", itemType: "seoPage", maxItems: 20,
    help: "Change how a built-in page looks in Google, or hide it.",
    fields: [{ name: "path", label: "Page", kind: "select", required: true, options: SEO_PATHS }, ...seoInner],
  },
  {
    name: "organization", label: "About the GSA (for Google's knowledge panel)", kind: "object",
    fields: [
      { name: "legalName", label: "Full name", kind: "string", max: 120 },
      { name: "description", label: "One-line description", kind: "text", max: 300 },
      { name: "logo", label: "Logo (square)", kind: "image" },
      { name: "address", label: "Office address", kind: "string", max: 200, help: "e.g. Main Building, 3141 Chestnut St, Philadelphia, PA 19104" },
    ],
  },
  { name: "googleVerification", label: "Google Search Console code", kind: "string", max: 120, help: "From Search Console → Settings → Ownership → HTML tag: paste only the content=\"…\" value." },
  { name: "bingVerification", label: "Bing Webmaster code", kind: "string", max: 120 },
];

const eventFields: FieldSpec[] = [
  { name: "title", label: "Event name", kind: "string", max: 120, required: true },
  { name: "summary", label: "Summary", kind: "text", max: 500, required: true, help: "One or two sentences on event cards." },
  { name: "body", label: "Full description", kind: "richText", help: "Agenda, speakers, what to bring." },
  { name: "category", label: "Category", kind: "select", options: ["Academic", "Advocacy", "Community", "Trip", "Wellness", "Other"] },
  { name: "department", label: "Organized by (shown as Hosted by)", kind: "string", max: 120 },
  { name: "image", label: "Main image", kind: "image", help: "Wide (16:9) works best. Only photos you may post." },
  { name: "gallery", label: "Event photos", kind: "images", maxItems: 200, help: "After the event. Only photos everyone in them is OK being public." },
  { name: "status", label: "Status", kind: "select", options: STATUS, showIf: { field: "$repeats", equals: false } },
  { name: "previousStartsAt", label: "Originally planned for", kind: "datetime", showIf: { field: "$repeats", equals: false } },
  { name: "dateTentative", label: "Date is tentative", kind: "bool", showIf: { field: "$repeats", equals: false } },
  { name: "startsAt", label: "Starts", kind: "datetime", showIf: { field: "$repeats", equals: false } },
  { name: "endsAt", label: "Ends", kind: "datetime", showIf: { field: "$repeats", equals: false } },
  {
    name: "dates", label: "Repeating dates", kind: "list", itemType: "eventDate", maxItems: 60,
    help: "Add dates here for an event that happens several times, like the Free Produce pop-ups. Leave empty for a one-time event.",
    fields: [
      { name: "startsAt", label: "Starts", kind: "datetime" },
      { name: "endsAt", label: "Ends", kind: "datetime" },
      { name: "status", label: "Status", kind: "select", options: STATUS },
      { name: "previousStartsAt", label: "Originally planned for", kind: "datetime" },
      { name: "dateTentative", label: "Tentative", kind: "bool" },
      { name: "venue", label: "Location (if different)", kind: "string", max: 200 },
      { name: "note", label: "Note for this date", kind: "string", max: 120 },
      { name: "registrationUrl", label: "Registration link for this date", kind: "url" },
      { name: "soldOut", label: "Full", kind: "bool" },
      { name: "gallery", label: "Photos from this date", kind: "images", maxItems: 200 },
    ],
  },
  { name: "modality", label: "Format", kind: "select", options: ["In person", "Virtual", "Hybrid"] },
  { name: "venue", label: "Location", kind: "string", max: 200 },
  { name: "onlineDetails", label: "How to join online", kind: "string", max: 300, help: "Public only. Never paste private meeting links." },
  { name: "accessibility", label: "Accessibility information", kind: "text", max: 600 },
  { name: "eligibility", label: "Who can attend", kind: "string", max: 200 },
  { name: "cost", label: "Price", kind: "string", max: 80, help: "\"Free\" shows a Free tag." },
  { name: "registrationUrl", label: "DragonLink RSVP / registration link", kind: "url", help: "Paste the DragonLink event page. Shows an RSVP button on the event." },
  { name: "soldOut", label: "Sold out / full", kind: "bool" },
  { name: "registrationOpensAt", label: "Registration opens", kind: "datetime" },
  { name: "registrationClosesAt", label: "Registration closes", kind: "datetime" },
  seoField,
];

const postFields = (kind: string): FieldSpec[] => [
  { name: "title", label: "Title", kind: "string", max: 120, required: true },
  { name: "publishedOn", label: "Publication date", kind: "date", required: true },
  ...(kind === "newsletter" ? [{ name: "issueMonth", label: "Issue month", kind: "month" as const, required: true }] : []),
  { name: "summary", label: "Summary", kind: "text", max: 500, required: true, help: "1 to 3 sentences." },
  { name: "link", label: "Link to the full update", kind: "link", fields: link, required: kind === "newsletter" },
  { name: "relatedEvents", label: "Related events", kind: "refs", to: "event", maxItems: 12 },
];

const pageFields: FieldSpec[] = [
  { name: "title", label: "Page title", kind: "string", max: 100, required: true },
  { name: "intro", label: "Intro text", kind: "text", max: 500 },
  { name: "body", label: "Page content", kind: "richText", help: "Use \"## \" at the start of a line for a section heading." },
  { name: "links", label: "Helpful links", kind: "links", fields: link, maxItems: 20 },
  seoField,
];

export const TYPES: TypeSpec[] = [
  { id: "event", type: "event", label: "Events", one: "event", titleField: "title", dateField: "startsAt", edit: "owner", publish: "publishers", fields: eventFields },
  ...(["newsletter", "announcement", "recap"] as const).map((k): TypeSpec => ({
    id: k, type: "post", label: { newsletter: "Newsletters", announcement: "Announcements", recap: "Recaps" }[k], one: k, fixed: { kind: k },
    titleField: "title", dateField: "publishedOn", edit: "officers", publish: "publishers", fields: postFields(k),
  })),
  { id: "aboutPage", type: "page", label: "About page", one: "page", singleton: "aboutPage", titleField: "title", edit: "publishers", publish: "publishers", fields: pageFields },
  { id: "getInvolvedPage", type: "page", label: "Get Involved page", one: "page", singleton: "getInvolvedPage", titleField: "title", edit: "publishers", publish: "publishers", fields: pageFields },
  {
    id: "alumniPage", type: "page", label: "Alumni page", one: "page", singleton: "alumniPage", titleField: "title", edit: "publishers", publish: "admins",
    fields: [{ name: "enabled", label: "Show the Alumni page on the website", kind: "bool", help: "Off until you're ready. When off, /alumni/ doesn't exist and nothing links to it." }, ...pageFields],
  },
  {
    id: "boardTerm", type: "boardTerm", label: "Board terms", one: "board term", titleField: "academicYear", edit: "admins", publish: "admins",
    fields: [
      { name: "academicYear", label: "Academic year (e.g. 2026–27)", kind: "string", max: 9, required: true },
      {
        name: "members", label: "Board members", kind: "list", itemType: "boardMember", maxItems: 60,
        help: "Shown on the About page in this order. People synced from the portal roster are marked and updated there.",
        fields: [
          { name: "name", label: "Name", kind: "string", max: 100, required: true },
          { name: "role", label: "Position", kind: "string", max: 100, required: true },
          { name: "department", label: "Group", kind: "string", max: 60 },
          { name: "bio", label: "Bio", kind: "text", max: 1500 },
          { name: "headshot", label: "Photo", kind: "image" },
        ],
      },
    ],
  },
  {
    id: "resource", type: "resource", label: "Resources", one: "resource", titleField: "title", dateField: "verifiedOn", edit: "officers", publish: "publishers",
    fields: [
      { name: "title", label: "Resource name", kind: "string", max: 120, required: true },
      { name: "category", label: "Category", kind: "select", required: true, options: ["New students", "Academic support", "Careers", "Wellness", "International students", "Campus services", "Other"] },
      { name: "description", label: "Description", kind: "text", max: 350, required: true },
      { name: "audience", label: "Who it's for", kind: "string", max: 100 },
      { name: "url", label: "Official link", kind: "url", required: true },
      { name: "verifiedOn", label: "Last checked", kind: "date", required: true, help: "Re-check each term." },
    ],
  },
  {
    id: "organization", type: "organization", label: "Organizations", one: "organization", titleField: "title", dateField: "verifiedOn", edit: "officers", publish: "publishers",
    fields: [
      { name: "title", label: "Organization name", kind: "string", max: 120, required: true },
      { name: "category", label: "Category", kind: "string", max: 100, required: true, help: "Spell it the same way each time, e.g. \"Cultural\"." },
      { name: "description", label: "Description", kind: "text", max: 350, required: true },
      { name: "url", label: "DragonLink or official page", kind: "url", required: true },
      { name: "verifiedOn", label: "Last checked", kind: "date", required: true },
    ],
  },
  {
    id: "governingDocument", type: "governingDocument", label: "Constitution & bylaws", one: "document", titleField: "title", dateField: "amendedOn", edit: "admins", publish: "admins", twoAdmins: true,
    fields: [
      { name: "title", label: "Title", kind: "string", max: 120, required: true },
      { name: "kind", label: "Type", kind: "select", required: true, options: [{ value: "constitution", label: "Constitution" }, { value: "bylaws", label: "Bylaws" }, { value: "policy", label: "Other policy" }] },
      { name: "adoptedOn", label: "Adopted on", kind: "date" },
      { name: "amendedOn", label: "Last amended", kind: "date", help: "Update this every time." },
      { name: "summary", label: "One-line summary", kind: "text", max: 240 },
      { name: "pdf", label: "Official PDF", kind: "file" },
      { name: "body", label: "Full text", kind: "richText", help: "\"## \" for each Article, \"### \" for each Section." },
    ],
  },
  {
    id: "siteSettings", type: "siteSettings", label: "Site settings", one: "settings", singleton: "siteSettings", titleField: "email", edit: "admins", publish: "admins",
    fields: [
      { name: "email", label: "GSA email", kind: "email", required: true },
      { name: "dragonLinkUrl", label: "GSA DragonLink page", kind: "url", required: true },
      { name: "socialLinks", label: "Social media links", kind: "links", fields: link, maxItems: 8, help: "Link text = platform name, e.g. Instagram." },
      { name: "homeShortcuts", label: "Home page shortcuts", kind: "links", fields: link, maxItems: 6 },
      {
        name: "eboardApplication", label: "E-Board applications", kind: "object",
        fields: [
          { name: "open", label: "Accepting applications", kind: "bool" },
          { name: "url", label: "Application form link", kind: "url" },
        ],
      },
      { name: "currentBoardTerm", label: "Current board (About page)", kind: "ref", to: "boardTerm" },
      { name: "featuredAnnouncement", label: "Home page announcement", kind: "ref", to: "post", filter: "kind == \"announcement\"" },
    ],
  },
  {
    id: "seoSettings", type: "seoSettings", label: "Search & sharing", one: "settings", singleton: "seoSettings", titleField: "siteName", edit: "admins", publish: "admins",
    fields: seoSettingsFields,
  },
];

export const typeById = (id: unknown) => {
  const t = typeof id === "string" ? TYPES.find((x) => x.id === id) : undefined;
  if (!t) throw new HttpError(404, "Unknown section.");
  return t;
};

/** Which portal section a stored document belongs to. */
export function sectionOf(doc: { _id: string; _type: string; kind?: unknown }): TypeSpec | null {
  const id = doc._id.replace(/^drafts\./, "");
  return (
    TYPES.find((t) => t.singleton === id) ??
    TYPES.find((t) => !t.singleton && t.type === doc._type && (!t.fixed || Object.entries(t.fixed).every(([k, v]) => doc[k as keyof typeof doc] === v))) ??
    null
  );
}

// ---- Values ------------------------------------------------------------------------------------------------

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const keyRe = /^[A-Za-z0-9_-]{1,40}$/;
let keySeq = 0;
export const newKey = () => `p${Date.now().toString(36)}${(keySeq++).toString(36)}`;
const asKey = (v: unknown) => (typeof v === "string" && keyRe.test(v) ? v : newKey());

function bad(f: FieldSpec, msg: string, path: string): never {
  throw new HttpError(400, `${path}${f.label}: ${msg}`);
}

function text(f: FieldSpec, v: unknown, path: string, multiline: boolean): string | null {
  if (v === undefined || v === null || (typeof v === "string" && !v.trim())) return null;
  if (typeof v !== "string") bad(f, "must be text.", path);
  const s = multiline ? (v as string).replace(/\r\n/g, "\n").trim() : (v as string).trim();
  if (CONTROL.test(s) || (!multiline && /\n/.test(s))) bad(f, "contains characters that aren't allowed.", path);
  if (f.max && s.length > f.max) bad(f, `must be ${f.max} characters or fewer.`, path);
  if (f.min && s.length < f.min) bad(f, `must be at least ${f.min} characters.`, path);
  return s;
}

const optionValues = (f: FieldSpec) => (f.options ?? []).map((o) => (typeof o === "string" ? o : o.value));

/** Turns what the portal sends for one field into the value Sanity stores, or null to clear it. */
export function toStored(f: FieldSpec, v: unknown, path = ""): unknown {
  switch (f.kind) {
    case "string":
      return text(f, v, path, false);
    case "text":
      return text(f, v, path, true);
    case "email": {
      const s = text(f, v, path, false);
      if (s && !/^[^\s@<>()",;:]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(s)) bad(f, "must be an email address.", path);
      return s;
    }
    case "url": {
      try {
        return httpsUrl(v, f.label);
      } catch {
        return bad(f, "must be a full link starting with https://.", path);
      }
    }
    case "date": {
      const s = text(f, v, path, false);
      if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s)))) bad(f, "must be a date.", path);
      return s;
    }
    case "month": {
      const s = text(f, v, path, false);
      if (s && !/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) bad(f, "must be a month like 2027-01.", path);
      return s;
    }
    case "datetime": {
      if (v === undefined || v === null || v === "") return null;
      if (typeof v !== "string" || Number.isNaN(Date.parse(v))) bad(f, "must be a date and time.", path);
      return new Date(v as string).toISOString();
    }
    case "bool":
      return v === true ? true : v === false ? false : null;
    case "select": {
      const s = text(f, v, path, false);
      if (s && !optionValues(f).includes(s)) bad(f, `must be one of: ${optionValues(f).join(", ")}.`, path);
      return s;
    }
    case "tags": {
      if (v == null) return null;
      if (!Array.isArray(v)) bad(f, "must be a list.", path);
      return (v as unknown[]).map((x) => text({ ...f, max: 80 }, x, path, false)).filter(Boolean);
    }
    case "image":
      return image(f, v, path);
    case "images": {
      if (v == null) return null;
      if (!Array.isArray(v)) bad(f, "must be a list of photos.", path);
      if (f.maxItems && (v as unknown[]).length > f.maxItems) bad(f, `can have up to ${f.maxItems} photos.`, path);
      return (v as unknown[]).map((x, i) => ({ _key: asKey((x as { _key?: unknown })?._key), ...image(f, x, `${path}photo ${i + 1} · `)! }));
    }
    case "file": {
      if (v == null) return null;
      const id = (v as { assetId?: unknown }).assetId;
      if (typeof id !== "string" || !/^file-[A-Za-z0-9]+-pdf$/.test(id)) bad(f, "must be an uploaded PDF.", path);
      return { _type: "file", asset: { _type: "reference", _ref: id } };
    }
    case "link":
      return v == null ? null : { _type: "publicLink", ...(objectValue(f, v, path) as object) };
    case "links": {
      if (v == null) return null;
      if (!Array.isArray(v)) bad(f, "must be a list.", path);
      if (f.maxItems && (v as unknown[]).length > f.maxItems) bad(f, `can have up to ${f.maxItems} links.`, path);
      return (v as unknown[]).map((x, i) => ({ _key: asKey((x as { _key?: unknown })?._key), _type: "publicLink", ...(objectValue(f, x, `${path}link ${i + 1} · `) as object) }));
    }
    case "object":
      return v == null ? null : objectValue(f, v, path);
    case "list": {
      if (v == null) return null;
      if (!Array.isArray(v)) bad(f, "must be a list.", path);
      if (f.maxItems && (v as unknown[]).length > f.maxItems) bad(f, `can have up to ${f.maxItems} entries.`, path);
      return (v as unknown[]).map((x, i) => ({ _key: asKey((x as { _key?: unknown })?._key), _type: f.itemType, ...(objectValue(f, x, `${path}#${i + 1} · `) as object) }));
    }
    case "ref": {
      if (v == null || v === "") return null;
      if (typeof v !== "string" || !/^[A-Za-z0-9_-]{2,80}$/.test(v)) bad(f, "isn't valid.", path);
      return { _type: "reference", _ref: v };
    }
    case "refs": {
      if (v == null) return null;
      if (!Array.isArray(v)) bad(f, "must be a list.", path);
      if (f.maxItems && (v as unknown[]).length > f.maxItems) bad(f, `can have up to ${f.maxItems}.`, path);
      return (v as unknown[]).map((id) => {
        if (typeof id !== "string" || !/^[A-Za-z0-9_-]{2,80}$/.test(id)) bad(f, "has an invalid entry.", path);
        return { _key: newKey(), _type: "reference", _ref: id, _weak: true };
      });
    }
    case "richText":
      return v == null ? null : fromMarkdown(f, v, path);
  }
}

function image(f: FieldSpec, v: unknown, path: string) {
  if (v == null) return null;
  const o = v as { assetId?: unknown; alt?: unknown; credit?: unknown };
  if (typeof o.assetId !== "string" || !/^image-[A-Za-z0-9]+-\d+x\d+-(jpg|png|webp)$/.test(o.assetId)) bad(f, "must be an uploaded photo.", path);
  const alt = typeof o.alt === "string" ? o.alt.trim() : "";
  if (alt.length < 5 || alt.length > 180 || CONTROL.test(alt)) bad(f, "each photo needs a description of 5 to 180 characters.", path);
  const credit = typeof o.credit === "string" && o.credit.trim() ? o.credit.trim().slice(0, 150) : undefined;
  return { _type: "publicImage", asset: { _type: "reference", _ref: o.assetId }, alt, ...(credit ? { credit } : {}) };
}

function objectValue(f: FieldSpec, v: unknown, path: string) {
  if (typeof v !== "object" || v === null || Array.isArray(v)) bad(f, "isn't valid.", path);
  const out: Record<string, unknown> = {};
  for (const sub of f.fields ?? []) {
    const val = toStored(sub, (v as Record<string, unknown>)[sub.name], `${path}${f.label} · `);
    // Inside objects and list items a false checkbox is kept: "not accepting applications" must be stored.
    if (val !== null && !(Array.isArray(val) && !val.length)) out[sub.name] = val;
    else if (val === null && sub.required) bad(sub, "is required.", `${path}${f.label} · `);
  }
  return out;
}

// ---- Formatted text: Sanity blocks <-> simple Markdown ---------------------------------------------------
// Supported: paragraphs, "## " and "### " headings, "- " and "1. " lists, **bold**, *italic*, [text](https://…).

type Span = { _type: "span"; _key: string; text: string; marks: string[] };
type Block = { _type: "block"; _key: string; style: string; markDefs: { _key: string; _type: "link"; href: string }[]; children: Span[]; listItem?: string; level?: number };

function inline(f: FieldSpec, line: string, path: string): Pick<Block, "children" | "markDefs"> {
  const children: Span[] = [];
  const markDefs: Block["markDefs"] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const push = (text: string, marks: string[]) => text && children.push({ _type: "span", _key: newKey(), text, marks });
  while ((m = re.exec(line))) {
    push(line.slice(last, m.index), []);
    if (m[1] !== undefined) push(m[1], ["strong"]);
    else if (m[2] !== undefined) push(m[2], ["em"]);
    else {
      let href: string | null;
      try {
        href = httpsUrl(m[4], "Link");
      } catch {
        bad(f, `the link "${m[3]}" must start with https://.`, path);
      }
      const k = newKey();
      markDefs.push({ _key: k, _type: "link", href: href! });
      push(m[3], [k]);
    }
    last = re.lastIndex;
  }
  push(line.slice(last), []);
  if (!children.length) children.push({ _type: "span", _key: newKey(), text: "", marks: [] });
  return { children, markDefs };
}

export function fromMarkdown(f: FieldSpec, v: unknown, path = ""): Block[] | null {
  if (typeof v !== "string") bad(f, "must be text.", path);
  const src = (v as string).replace(/\r\n/g, "\n");
  if (src.length > 60_000) bad(f, "is too long.", path);
  if (CONTROL.test(src)) bad(f, "contains characters that aren't allowed.", path);
  const blocks: Block[] = [];
  for (const para of src.split(/\n{2,}/)) {
    for (const raw of para.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      let style = "normal";
      let listItem: string | undefined;
      let body = line;
      if (line.startsWith("### ")) [style, body] = ["h3", line.slice(4)];
      else if (line.startsWith("## ")) [style, body] = ["h2", line.slice(3)];
      else if (/^[-*] /.test(line)) [listItem, body] = ["bullet", line.slice(2)];
      else if (/^\d+\. /.test(line)) [listItem, body] = ["number", line.replace(/^\d+\. /, "")];
      blocks.push({ _type: "block", _key: newKey(), style, ...inline(f, body, path), ...(listItem ? { listItem, level: 1 } : {}) });
    }
  }
  return blocks.length ? blocks : null;
}

export function toMarkdown(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  const out: string[] = [];
  let prevList = false;
  for (const b of blocks as Block[]) {
    if (b?._type !== "block") continue;
    const defs = new Map((b.markDefs ?? []).map((d) => [d._key, d]));
    const text = (b.children ?? [])
      .map((c) => {
        let t = c.text ?? "";
        for (const mk of c.marks ?? []) {
          if (mk === "strong") t = `**${t}**`;
          else if (mk === "em") t = `*${t}*`;
          else if (defs.get(mk)?.href) t = `[${t}](${defs.get(mk)!.href})`;
        }
        return t;
      })
      .join("");
    const prefix = b.listItem === "bullet" ? "- " : b.listItem === "number" ? "1. " : b.style === "h2" ? "## " : b.style === "h3" ? "### " : "";
    const isList = !!b.listItem;
    if (out.length) out.push(isList && prevList ? "\n" : "\n\n");
    out.push(prefix + text);
    prevList = isList;
  }
  return out.join("");
}

// ---- Stored -> what the portal edits -------------------------------------------------------------------

export function toForm(f: FieldSpec, v: unknown): unknown {
  switch (f.kind) {
    case "image": {
      const o = v as { asset?: { _ref?: string }; alt?: string; credit?: string } | undefined;
      return o?.asset?._ref ? { assetId: o.asset._ref, alt: o.alt ?? "", credit: o.credit ?? "" } : null;
    }
    case "images":
      return Array.isArray(v) ? v.map((x) => ({ _key: x._key, ...(toForm({ ...f, kind: "image" }, x) as object) })).filter((x) => (x as { assetId?: string }).assetId) : [];
    case "file": {
      const o = v as { asset?: { _ref?: string } } | undefined;
      return o?.asset?._ref ? { assetId: o.asset._ref } : null;
    }
    case "link":
    case "object": {
      const o = (v ?? {}) as Record<string, unknown>;
      return v == null && f.kind === "link" ? null : Object.fromEntries((f.fields ?? []).map((s) => [s.name, toForm(s, o[s.name])]));
    }
    case "links":
    case "list":
      return Array.isArray(v) ? v.map((x) => ({ _key: x._key, ...Object.fromEntries((f.fields ?? []).map((s) => [s.name, toForm(s, x[s.name])])) })) : [];
    case "ref":
      return (v as { _ref?: string } | undefined)?._ref ?? "";
    case "refs":
      return Array.isArray(v) ? v.map((x) => x?._ref).filter(Boolean) : [];
    case "richText":
      return toMarkdown(v);
    case "bool":
      return v === true;
    case "tags":
      return Array.isArray(v) ? v : [];
    default:
      return v ?? "";
  }
}

/** Checks the whole body for one section; returns Sanity values keyed by field. */
export function fieldsFor(t: TypeSpec, body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const f of t.fields) {
    if (f.readOnly || !(f.name in body)) continue;
    out[f.name] = toStored(f, body[f.name]);
  }
  if (t.fixed) Object.assign(out, t.fixed);
  return out;
}

/** What still blocks publishing: required fields that are empty. Type-specific checks come from site.ts. */
export function requiredProblems(t: TypeSpec, doc: Record<string, unknown>): string[] {
  const p: string[] = [];
  const empty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && !v.length);
  for (const f of t.fields) if (f.required && empty(doc[f.name])) p.push(`Fill in "${f.label}".`);
  for (const f of t.fields) {
    if (f.kind !== "list" || !Array.isArray(doc[f.name])) continue;
    (doc[f.name] as Record<string, unknown>[]).forEach((item, i) => {
      for (const s of f.fields ?? []) if (s.required && empty(item[s.name])) p.push(`${f.label} #${i + 1}: fill in "${s.label}".`);
    });
  }
  return p;
}

