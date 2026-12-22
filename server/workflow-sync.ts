// Use manual redirects; non-2xx responses fail closed. Pages/Workers may not support redirect:"error" without a compatibility flag.
/**
 * Outbound HQ mirror adapter. D1 remains authoritative. This module is inert until
 * a server-side, authorized caller opts into writes and configures a dedicated
 * HQ connection. It cannot publish Sanity content, import Notion edits, or delete
 * Notion pages. The manual delivery service serializes writes before calling this adapter.
 */
import type { Env } from "./types.ts";

export type WorkflowNotionEnv = Env & {
  WORKFLOW_NOTION_WRITE_ENABLED?: string;
  WORKFLOW_NOTION_TOKEN?: string;
  WORKFLOW_NOTION_EVENTS_SOURCE?: string;
  WORKFLOW_NOTION_TASKS_SOURCE?: string;
  WORKFLOW_NOTION_WEBSITE_SOURCE?: string;
  WORKFLOW_NOTION_REQUESTS_SOURCE?: string;
};

export type WorkflowNotionTarget = "notion_event" | "notion_task" | "notion_website" | "notion_request";
type Operation = "upsert" | "archive";
export type WorkflowNotionInput = { target: WorkflowNotionTarget; payload: Record<string, unknown>; operation: Operation };
export type MirrorProjection = { target: WorkflowNotionTarget; key: string; revision: number; title: string; snapshot: string };
type MirrorStatus = "preview" | "not_configured" | "synced" | "unchanged" | "stale" | "conflict" | "retry" | "failed";
export type MirrorResult = { status: MirrorStatus; projection: MirrorProjection; externalId?: string; reason?: string; retryAfterSeconds?: number };
const ID = /^[a-f0-9]{8}(?:-?[a-f0-9]{4}){3}-?[a-f0-9]{12}$/i;
const KEY = /^[a-zA-Z0-9_.:-]{1,180}$/;

function object(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("Expected a workflow record.");
  return v as Record<string, unknown>;
}

function string(v: unknown, max: number, name: string, allowEmpty = false): string {
  if (typeof v !== "string" || v.length > max || (!allowEmpty && !v.trim())) throw new Error(`Invalid ${name}.`);
  return v;
}

function choice<T extends string>(v: unknown, values: readonly T[], name: string): T {
  if (typeof v !== "string" || !values.includes(v as T)) throw new Error(`Invalid ${name}.`);
  return v as T;
}

function integer(v: unknown, min: number, max: number, name: string): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min || v > max) throw new Error(`Invalid ${name}.`);
  return v;
}

function key(v: unknown, name: string): string {
  if (typeof v !== "string" || !KEY.test(v)) throw new Error(`Invalid ${name}.`);
  return v;
}

function uuid(v: unknown): string {
  if (typeof v !== "string" || !ID.test(v)) throw new Error("Invalid event UUID.");
  return v.replace(/-/g, "").toLowerCase();
}

function day(v: unknown): string {
  const s = string(v, 10, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error("Invalid date.");
  const d = new Date(`${s}T00:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new Error("Invalid date.");
  return s;
}

/** Adapt only the approved outbox target and payload. No type coercion or title matching. */
export function workflowNotionInput(target: WorkflowNotionTarget, payload: unknown, operation: Operation = "upsert"): WorkflowNotionInput {
  return { target, payload: object(typeof payload === "string" ? JSON.parse(payload) : payload), operation };
}

/** Explicit projection. Unknown fields (notes, private contacts, finance details, credentials, AI prompts) are never copied. */
export function previewWorkflowSync(input: WorkflowNotionInput): MirrorProjection {
  const { target, payload: p, operation } = input;
  if (operation !== "upsert" && operation !== "archive") throw new Error("Invalid mirror operation.");
  let projection: Omit<MirrorProjection, "snapshot">;
  let safe: Record<string, unknown>;
  if (target === "notion_event") {
    const event_uuid = uuid(p.event_uuid);
    const revision = integer(p.workflow_revision, 1, Number.MAX_SAFE_INTEGER, "workflow revision");
    const title = string(p.title, 150, "title");
    safe = {
      event_uuid, revision, title, event_date: day(p.event_date),
      level: integer(p.level, 1, 3, "event level"), department: string(p.department, 80, "department"),
      needs_purchase: integer(p.needs_purchase, 0, 1, "purchase flag") === 1,
      status: operation === "archive" ? "archived" : choice(p.status, ["planning", "done", "canceled"] as const, "event status"),
      site_event_id: p.site_event_id == null ? null : key(p.site_event_id, "website record ID"),
    };
    projection = { target, key: `event:${event_uuid}`, revision, title };
  } else if (target === "notion_task") {
    const event_uuid = uuid(p.event_uuid);
    const revision = integer(p.workflow_revision, 1, Number.MAX_SAFE_INTEGER, "workflow revision");
    const title = string(p.title, 150, "title");
    const taskKey = key(p.key, "task key");
    safe = { event_uuid, revision, key: taskKey, title,
      department: string(p.department, 80, "department"), due: day(p.due),
      status: operation === "archive" ? "archived" : choice(p.status, ["proposed", "assigned", "accepted", "todo", "doing", "in_progress", "blocked", "done", "canceled", "superseded"] as const, "task status") };
    projection = { target, key: `task:${event_uuid}:${taskKey}`, revision, title };
  } else if (target === "notion_request") {
    if (operation !== "upsert") throw new Error("Request mirror supports status updates only.");
    const reference = string(p.reference, 40, "reference");
    const kind = choice(p.kind, ["cosponsor","feedback","lounge","equipment"] as const,"request kind");
    const space = kind === "lounge" || kind === "equipment";
    if (!(space ? /^SR-\d{4,}$/ : /^GSA-\d{5,}$/).test(reference)) throw new Error("Invalid request reference.");
    const status = space ? choice(p.status, ["new","approved","declined","canceled","returned"] as const,"request status") : choice(p.status, ["new","triage","approved","declined","done"] as const,"request status");
    const revision = integer(p.revision,1,Number.MAX_SAFE_INTEGER,"request revision");
    const labels = {cosponsor:"Co-sponsorship", feedback:"Feedback", lounge:"Lounge", equipment:"Equipment"};
    safe = {reference,kind,status,revision};
    projection = {target,key:"request:"+reference,revision,title:reference+" · "+labels[kind]+" · "+status};
  } else if (target === "notion_website") {
    // Only reviewed public revisions. Drafts and confidential editorial fields remain in
    // Sanity/D1. Every archived public revision gets its own permanent key and is immutable.
    if (p.public_approved !== true) throw new Error("The website revision is not approved for the public archive.");
    if (operation !== "upsert") throw new Error("Website revision records cannot be replaced or deleted.");
    const documentId = key(p.document_id, "website document ID");
    const revisionId = key(p.revision_id, "website revision ID");
    const title = string(p.title, 150, "title");
    const urlValue = string(p.public_url, 2000, "public URL");
    let url: URL;
    try { url = new URL(urlValue); } catch { throw new Error("Invalid public URL."); }
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) throw new Error("Public archive URLs must be HTTPS without credentials, query or fragment.");
    safe = { document_id: documentId, revision_id: revisionId, title,
      public_url: url.toString(), public_text: string(p.public_text ?? "", 20_000, "public website text", true) };
    projection = { target, key: `website:${documentId}:${revisionId}`, revision: 1, title };
  } else {
    throw new Error("Unsupported mirror target.");
  }
  return { ...projection, snapshot: JSON.stringify(safe) };
}

type Rich = { type?: string; plain_text?: string; text?: { content?: string; link?: unknown } };
export type NotionPage = {
  id?: unknown; archived?: unknown; in_trash?: unknown;
  properties?: Record<string, { type?: string; title?: Rich[]; rich_text?: Rich[]; number?: number }>;
};
const property = (page: NotionPage, name: string) => page.properties?.[name];
export function textOf(page: NotionPage, name: string, type: "title" | "rich_text"): string | null {
  const prop = property(page, name);
  if (!prop || prop.type !== type || !Array.isArray(prop[type])) return null;
  const blocks = prop[type]!;
  if (!blocks.every(b => b && typeof b === "object" && b.type === "text" && !b.text?.link && typeof (b.plain_text ?? b.text?.content) === "string")) return null;
  return blocks.map(b => b.plain_text ?? b.text?.content).join("");
}

function rich(s: string) {
  // The API permits ≤2000 characters per item; split without losing any content or surrogate pairs.
  const points = Array.from(s);
  const blocks: { type: string; text: { content: string } }[] = [];
  for (let i = 0; i < points.length; i += 900) blocks.push({ type: "text", text: { content: points.slice(i, i + 900).join("") } });
  return blocks;
}

export async function digest(p: MirrorProjection): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify([p.key, p.revision, p.title, p.snapshot]));
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).map(b => b.toString(16).padStart(2, "0")).join("");
}

function properties(p: MirrorProjection, checksum: string) {
  return {
    Name: { title: rich(p.title) },
    "Portal ID": { rich_text: rich(p.key) },
    "Portal Revision": { number: p.revision },
    "Portal Snapshot": { rich_text: rich(p.snapshot) },
    "Portal Digest": { rich_text: rich(checksum) },
  };
}

export function workflowNotionConfig(env: WorkflowNotionEnv, target: WorkflowNotionTarget) {
  const source = ({ notion_event: env.WORKFLOW_NOTION_EVENTS_SOURCE, notion_task: env.WORKFLOW_NOTION_TASKS_SOURCE, notion_website: env.WORKFLOW_NOTION_WEBSITE_SOURCE, notion_request: env.WORKFLOW_NOTION_REQUESTS_SOURCE })[target]?.trim();
  const token = env.WORKFLOW_NOTION_TOKEN?.trim();
  if (!source || !ID.test(source) || !token) return null;
  // A dedicated source for each kind prevents accidental writes to the Docs or Calendar DB.
  const normalize = (s: string | undefined) => s?.trim().replace(/-/g, "").toLowerCase();
  const configured = [env.WORKFLOW_NOTION_EVENTS_SOURCE, env.WORKFLOW_NOTION_TASKS_SOURCE, env.WORKFLOW_NOTION_WEBSITE_SOURCE, env.WORKFLOW_NOTION_REQUESTS_SOURCE].filter(Boolean).map(normalize);
  if (new Set(configured).size !== configured.length ||
      [env.NOTION_DOCS_SOURCE, env.NOTION_CALENDAR_SOURCE, env.NOTION_TEAM_SOURCE].map(normalize).includes(normalize(source)) ||
      token === env.NOTION_WRITE_TOKEN?.trim() || token === env.NOTION_TOKEN?.trim()) return null;
  return { source, token };
}

/**
 * One serialized, explicitly confirmed outbound operation. A dry-run never fetches.
 * Query by stable Portal ID; duplicate, manually edited or archived pages become
 * conflicts, not destructive writes. A timeout during creation requires reconciliation
 * before retrying (Notion has no unique constraint on its external ID property).
 */
export async function pushWorkflowNotion(
  env: WorkflowNotionEnv, input: WorkflowNotionInput,
  options: { confirmed?: boolean; fetcher?: typeof fetch } = {},
): Promise<MirrorResult> {
  const projection = previewWorkflowSync(input);
  const result = (status: MirrorStatus, extra: Omit<MirrorResult, "status" | "projection"> = {}): MirrorResult => ({ status, projection, ...extra });
  if (env.WORKFLOW_NOTION_WRITE_ENABLED !== "true" || (projection.target==="notion_request" && env.WORKFLOW_REQUEST_SYNC_ENABLED!=="true") || options.confirmed !== true) return result("preview");
  const config = workflowNotionConfig(env, projection.target);
  if (!config) return result("not_configured", { reason: "Configure a dedicated HQ token and separate data sources before writing." });
  const fetcher = options.fetcher ?? fetch;
  // Test injection changes the fetcher, never the credential destination hostname.
  const api = (method: string, path: string, body: unknown) => fetcher(`https://api.notion.com/v1/${path}`, {
    method, headers: { authorization: `Bearer ${config.token}`, "notion-version": "2025-09-03", "content-type": "application/json" },
    body: JSON.stringify(body), redirect: "manual", signal: AbortSignal.timeout(15_000),
  });
  function failure(res: Response, isCreate = false): MirrorResult {
    if (isCreate && res.status >= 500) return result("conflict", { reason: "Creation outcome uncertain; reconcile the stable Portal ID before retrying." });
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = res.headers.get("retry-after");
      const seconds = retryAfter == null ? 60 : Number(retryAfter);
      return result("retry", { reason: `Provider temporarily unavailable (${res.status}).`,
        retryAfterSeconds: Number.isFinite(seconds) ? Math.max(1, Math.min(3600, Math.ceil(seconds))) : 60 });
    }
    return result("failed", { reason: `Provider rejected the mirror operation (${res.status}).` });
  }
  let pages: unknown;
  try {
    const res = await api("POST", `data_sources/${encodeURIComponent(config.source)}/query`, {
      page_size: 2, filter: { property: "Portal ID", rich_text: { equals: projection.key } },
    });
    if (!res.ok) return failure(res);
    pages = await res.json();
  } catch { return result("retry", { reason: "Could not read the mirror; no write attempted." }); }
  if (!pages || typeof pages !== "object") return result("conflict", { reason: "Incomplete page lookup." });
  const query = pages as { results?: NotionPage[]; has_more?: boolean; next_cursor?: string | null };
  if (!Array.isArray(query.results) || query.has_more !== false || query.next_cursor || query.results.length > 1) {
    return result("conflict", { reason: "Ambiguous or incomplete Portal ID lookup." });
  }
  const checksum = await digest(projection);
  let existingId: string | null = null;
  if (query.results.length === 1) {
    const page = query.results[0];
    if (!page || typeof page.id !== "string" || !ID.test(page.id) || page.archived || page.in_trash) return result("conflict", { reason: "Existing mirror record needs review." });
    const revision = property(page, "Portal Revision")?.number;
    const oldKey = textOf(page, "Portal ID", "rich_text");
    const oldTitle = textOf(page, "Name", "title");
    const oldSnapshot = textOf(page, "Portal Snapshot", "rich_text");
    const oldDigest = textOf(page, "Portal Digest", "rich_text");
    if (oldKey !== projection.key || oldTitle == null || oldSnapshot == null || oldDigest == null ||
        property(page, "Portal Revision")?.type !== "number" || typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1 ||
        oldDigest !== await digest({ ...projection, revision, title: oldTitle, snapshot: oldSnapshot })) {
      return result("conflict", { reason: "Mirror content changed outside the workflow; review required." });
    }
    existingId = page.id;
    if (revision > projection.revision) return result("stale", { externalId: existingId });
    if (revision === projection.revision) {
      return oldDigest === checksum ? result("unchanged", { externalId: existingId }) :
        result("conflict", { reason: "The same revision has different content." });
    }
  }
  try {
    const body = { properties: properties(projection, checksum) };
    const res = existingId
      ? await api("PATCH", `pages/${encodeURIComponent(existingId)}`, body)
      : await api("POST", "pages", { parent: { type: "data_source_id", data_source_id: config.source }, ...body });
    if (!res.ok) return failure(res, !existingId);
    const page = await res.json() as NotionPage;
    if (typeof page.id !== "string" || !ID.test(page.id) || (existingId && page.id !== existingId)) {
      return result("conflict", { reason: "Provider returned an unexpected record; reconcile before retry." });
    }
    return result("synced", { externalId: page.id });
  } catch {
    return result("conflict", { reason: "Write outcome uncertain; reconcile stable Portal ID before retry." });
  }
}
