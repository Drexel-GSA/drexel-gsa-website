/** Minimal Cloudflare runtime types used by the Pages Functions (no extra dependency). */

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: { changes?: number; last_row_id?: number };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

/** The parts of an R2 bucket the portal uses (training files). */
export interface R2ObjectBody {
  body: ReadableStream;
  size: number;
}
export interface R2Bucket {
  put(key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface Env {
  /** Public site address for Site health checks (default https://drexelgsa.pages.dev). */
  SITE_URL?: string;
  /** "false" switches off visit and click counting. */
  ANALYTICS_ENABLED?: string;
  /** Optional separate salt for daily visitor hashes (defaults to RATE_SALT). */
  ANALYTICS_SALT?: string;
  /** Optional read-only GitHub token if the repository is private (Site health build/backup status). */
  GITHUB_STATUS_TOKEN?: string;
  /** Dedicated workflow mirror, independent of roster import and Notion OAuth. */
  WORKFLOW_NOTION_WRITE_ENABLED?: string;
  WORKFLOW_AUTO_SYNC_ENABLED?: string;
  WORKFLOW_INBOUND_REVIEW_ENABLED?: string;
  WORKFLOW_ADVANCED_SYNC_ENABLED?: string;
  WORKFLOW_WEBSITE_ARCHIVE_ENABLED?: string;
  WORKFLOW_SANITY_DRAFT_ENABLED?: string;
  WORKFLOW_NOTION_TOKEN?: string;
  WORKFLOW_NOTION_EVENTS_SOURCE?: string;
  WORKFLOW_NOTION_TASKS_SOURCE?: string;
  WORKFLOW_NOTION_WEBSITE_SOURCE?: string;
  WORKFLOW_NOTION_REQUESTS_SOURCE?: string;
  WORKFLOW_REQUEST_SYNC_ENABLED?: string;
  EVENT_SWARM_ENABLED?: string;
  EVENT_SWARM_AI_ENABLED?: string;
  EVENT_SWARM_MODEL?: string;
  ADVANCED_PORTAL_ENABLED?: string;
  ADVANCED_NOTION_ENABLED?: string;
  ADVANCED_AWARDS_ENABLED?: string;
  ADVANCED_APPLICATIONS_ENABLED?: string;
  ADVANCED_RECEIPTS_ENABLED?: string;
  TRAINING?: R2Bucket;
  NOTION_WRITE_TOKEN?: string;
  NOTION_CALENDAR_SOURCE?: string;
  NOTION_DOCS_SOURCE?: string;
  /** Data source id of the "Spending" database in GSA HQ. Finance sends spending requests there (portal to Notion only). */
  NOTION_FINANCE_SOURCE?: string;
  /** Optional secret: a Notion connection only for the Spending database. Falls back to NOTION_WRITE_TOKEN. */
  NOTION_FINANCE_TOKEN?: string;
  /** Optional portal email (server/mailer.ts): off unless EMAIL_SEND_ENABLED=true with RESEND_API_KEY and EMAIL_FROM. */
  EMAIL_SEND_ENABLED?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_REPLY_TO?: string;
  /** Workers AI (binding "AI"): Ask GSA and the email builder's Ask AI. */
  AI?: { run: (model: string, input: unknown) => Promise<unknown> };
  /** Optional model for the email builder. */
  EMAIL_AI_MODEL?: string;
  /** D1 database for the board portal (binding name "DB"). */
  DB?: D1Database;
  /** Cloudflare Access team domain, e.g. "drexelgsa.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN?: string;
  /** Audience (AUD) tag of the Access application protecting /portal and /api/portal. Comma-separate several. */
  ACCESS_AUD?: string;
  /** Explicit opt-in: accept a verified Notion session if no Access JWT is present. */
  PORTAL_ALLOW_NOTION_WITH_ACCESS?: string;
  /** Local development only: the signed-in email when the site runs on localhost. Ignored anywhere else. */
  DEV_AUTH_EMAIL?: string;
  /** Comma-separated emails that become portal admins on first sign-in (setup only). */
  BOOTSTRAP_ADMINS?: string;
  /** Password sign-in for copies without Cloudflare Access (server/session.ts). All three are needed. */
  PORTAL_LOGIN_EMAIL?: string;
  PORTAL_LOGIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  /** "Sign in with Notion" (server/notion-auth.ts). Client ID and secret from the public Notion integration;
   *  NOTION_SIGNIN_WORKSPACES = comma-separated Notion workspace IDs whose members may sign in. Needs SESSION_SECRET too. */
  NOTION_OAUTH_CLIENT_ID?: string;
  NOTION_OAUTH_CLIENT_SECRET?: string;
  NOTION_SIGNIN_WORKSPACES?: string;
  /** Team import from Notion (server/notion.ts). Both are needed; the key only needs to read. */
  NOTION_TOKEN?: string;
  NOTION_TEAM_SOURCE?: string;
  /** Tests only: a stand-in for https://api.notion.com. */
  NOTION_API_URL?: string;
  /** Cloudflare Turnstile secret for the public request form. */
  TURNSTILE_SECRET?: string;
  /** Website editing from the portal (server/sanity.ts). The token is an Editor robot token, kept as a secret. */
  SANITY_PROJECT_ID?: string;
  SANITY_DATASET?: string;
  SANITY_WRITE_TOKEN?: string;
  /** Salt for hashing IP addresses in rate limits. */
  RATE_SALT?: string;
}

export type Role = "admin" | "officer";

export type Member = {
  id: number;
  email: string;
  name: string;
  role: Role;
  department: string | null;
  title: string | null;
  active: number;
  offboarded_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Identity = { email: string; via: "access" | "password" | "notion" | "dev" };

/** What the portal middleware hands to every /api/portal route. */
export type PortalData = { member: Member; identity: Identity; access?: import("./portal-permissions.ts").AccessState };

export type Context<E = Env, D = Record<string, unknown>> = {
  request: Request;
  env: E;
  params: Record<string, string | string[]>;
  data: D;
  next: () => Promise<Response>;
  waitUntil?: (p: Promise<unknown>) => void;
};

export type PortalContext = Context<Env & { DB: D1Database }, PortalData>;


