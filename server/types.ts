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
  /** D1 database for the board portal (binding name "DB"). */
  DB?: D1Database;
  /** R2 bucket for training files (binding name "TRAINING"). Without it, lessons can still use text, videos and quizzes. */
  TRAINING?: R2Bucket;
  /** Cloudflare Access team domain, e.g. "drexelgsa.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN?: string;
  /** Audience (AUD) tag of the Access application protecting /portal and /api/portal. Comma-separate several. */
  ACCESS_AUD?: string;
  /** Local development only: the signed-in email when the site runs on localhost. Ignored anywhere else. */
  DEV_AUTH_EMAIL?: string;
  /** Comma-separated emails that become portal admins on first sign-in (setup only). */
  BOOTSTRAP_ADMINS?: string;
  /** Password sign-in for copies without Cloudflare Access (server/session.ts). All three are needed. */
  PORTAL_LOGIN_EMAIL?: string;
  PORTAL_LOGIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  /** Team import from Notion (server/notion.ts). Both are needed; the key only needs to read. */
  NOTION_TOKEN?: string;
  NOTION_TEAM_SOURCE?: string;
  /** Data source id of the Board calendar database in Notion (two-way sync). */
  NOTION_CALENDAR_SOURCE?: string;
  /** Data source id of the Docs database in Notion (constitution, policies and guides). */
  NOTION_DOCS_SOURCE?: string;
  /** Tests only: a stand-in for https://api.notion.com. */
  NOTION_API_URL?: string;
  /** Cloudflare Turnstile secret for the public request form. */
  TURNSTILE_SECRET?: string;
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
  invited_at?: string | null;
  first_seen_at?: string | null;
};

export type Identity = { email: string; via: "access" | "password" | "dev" };

/** What the portal middleware hands to every /api/portal route. */
export type PortalData = { member: Member; identity: Identity };

export type Context<E = Env, D = Record<string, unknown>> = {
  request: Request;
  env: E;
  params: Record<string, string | string[]>;
  data: D;
  next: () => Promise<Response>;
  waitUntil?: (p: Promise<unknown>) => void;
};

export type PortalContext = Context<Env & { DB: D1Database }, PortalData>;
