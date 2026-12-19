/**
 * Sign-in for the board portal.
 *
 * Production: Cloudflare Access sits in front of /portal and /api/portal. It shows the login page,
 * emails a one-time code, and adds a signed JWT to every request in the Cf-Access-Jwt-Assertion header.
 * We verify that JWT ourselves (signature, issuer, audience, expiry) so that a missing or misconfigured
 * Access rule can never let an unsigned request through.
 *
 * Test or self-hosted copy without Access: one password account with a signed cookie (server/session.ts).
 *
 * Local development: when ACCESS_* is not set AND the request is for localhost, DEV_AUTH_EMAIL (or an
 * x-dev-email header) is used as the signed-in email. This path is unreachable on a public hostname.
 */
import { notionLogin, notionSessionEmail } from "./notion-auth.ts";
import { sessionEmail } from "./session.ts";
import type { D1Database, Env, Identity, Member } from "./types.ts";

type Jwk = JsonWebKey & { kid?: string };
type Claims = { email?: unknown; iss?: unknown; aud?: unknown; exp?: unknown; nbf?: unknown; iat?: unknown; sub?: unknown };
type Fetcher = (input: string) => Promise<Response>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const LEEWAY_S = 30;
const JWKS_TTL_MS = 10 * 60 * 1000;

const jwksCache = new Map<string, { at: number; keys: Jwk[] }>();

export function teamOrigin(teamDomain: string) {
  const host = teamDomain.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return `https://${host}`;
}

function b64urlBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, "="));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function b64urlJson<T>(s: string): T {
  return JSON.parse(new TextDecoder().decode(b64urlBytes(s))) as T;
}

async function getKeys(origin: string, fetcher: Fetcher, refresh = false): Promise<Jwk[]> {
  const cached = jwksCache.get(origin);
  if (!refresh && cached && Date.now() - cached.at < JWKS_TTL_MS) return cached.keys;
  const res = await fetcher(`${origin}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access certs request failed: ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  jwksCache.set(origin, { at: Date.now(), keys });
  return keys;
}

/** Verifies a Cloudflare Access JWT. Returns the lower-cased email, or null when anything is off. */
export async function verifyAccessJwt(
  token: string,
  opts: { teamDomain: string; aud: string | string[]; fetcher?: Fetcher; now?: number },
): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return null;
  let header: { alg?: string; kid?: string };
  let claims: Claims;
  try {
    header = b64urlJson(parts[0]);
    claims = b64urlJson(parts[1]);
  } catch {
    return null;
  }
  if (header.alg !== "RS256" || !header.kid) return null;

  const origin = teamOrigin(opts.teamDomain);
  const fetcher = opts.fetcher ?? ((u: string) => fetch(u));
  let keys = await getKeys(origin, fetcher);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    // Access rotates its signing keys: refetch once before giving up.
    keys = await getKeys(origin, fetcher, true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) return null;

  const { kid: _kid, ...keyData } = jwk;
  void _kid;
  const key = await crypto.subtle.importKey("jwk", keyData, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    b64urlBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) return null;

  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (claims.iss !== origin) return null;
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  const accepted = Array.isArray(opts.aud) ? opts.aud : [opts.aud];
  if (!auds.some((a) => typeof a === "string" && accepted.includes(a))) return null;
  if (typeof claims.exp !== "number" || claims.exp < now - LEEWAY_S) return null;
  if (typeof claims.nbf === "number" && claims.nbf > now + LEEWAY_S) return null;
  if (typeof claims.email !== "string" || !claims.email.includes("@")) return null;
  return claims.email.trim().toLowerCase();
}

/** Public capability status only; no keys, workspace identifiers or token values. */
export function signInModes(env: Env) {
  const cloudflare = !!env.ACCESS_TEAM_DOMAIN?.trim() && !!env.ACCESS_AUD?.split(",").some(a=>a.trim());
  const accessIncomplete = !!(env.ACCESS_TEAM_DOMAIN?.trim() || env.ACCESS_AUD?.trim()) && !cloudflare;
  const notionConfigured = notionLogin(env) !== null;
  const notion = !accessIncomplete && notionConfigured && (!cloudflare || env.PORTAL_ALLOW_NOTION_WITH_ACCESS === "true");
  return { cloudflare, accessIncomplete, notionConfigured, notion };
}

/** Who is making this request, or null if nobody verifiably signed in. Fails closed. */
export async function identify(request: Request, env: Env, fetcher?: Fetcher): Promise<Identity | null> {
  const teamDomain = env.ACCESS_TEAM_DOMAIN?.trim();
  // Several AUD tags may be listed (comma-separated), e.g. production and preview Access applications.
  const aud = (env.ACCESS_AUD ?? "").split(",").map((a) => a.trim()).filter(Boolean);
  if (signInModes(env).accessIncomplete) return null;
  if (teamDomain && aud.length) {
    const token = request.headers.get("cf-access-jwt-assertion");
    if (!token) {
      if (!signInModes(env).notion) return null;
      const email = await notionSessionEmail(request,env);
      return email ? {email,via:"notion"} : null;
    }
    const email = await verifyAccessJwt(token, { teamDomain, aud, fetcher });
    return email ? { email, via: "access" } : null;
  }
  const signedIn = await sessionEmail(request, env);
  if (signedIn) return { email: signedIn, via: "password" };
  const viaNotion = await notionSessionEmail(request, env);
  if (viaNotion) return { email: viaNotion, via: "notion" };
  const host = new URL(request.url).hostname;
  const devEmail = env.DEV_AUTH_EMAIL?.trim();
  if (LOCAL_HOSTS.has(host) && devEmail) {
    const override = request.headers.get("x-dev-email")?.trim();
    return { email: (override || devEmail).toLowerCase(), via: "dev" };
  }
  return null;
}

export function bootstrapAdmins(env: Env): string[] {
  return (env.BOOTSTRAP_ADMINS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.includes("@"));
}

/**
 * The active roster entry for a signed-in email. Signing in through Access is not enough:
 * the email must be on the roster. BOOTSTRAP_ADMINS lets the first admins in before the roster exists.
 */
export async function resolveMember(db: D1Database, env: Env, email: string): Promise<Member | null> {
  const row = await db.prepare("SELECT * FROM members WHERE email = ?1").bind(email).first<Member>();
  if (row) {
    if (!row.active) return null;
    // The configured default account may have been imported as an officer before its first sign-in.
    if (row.role !== "admin" && bootstrapAdmins(env).includes(email.toLowerCase())) {
      const [updated] = await db.batch([
        db.prepare("UPDATE members SET role='admin' WHERE id=?1 RETURNING *").bind(row.id),
        db.prepare("INSERT INTO audit_log(actor_email,action,entity,entity_id,detail) VALUES(?1,'bootstrap_admin','member',?2,?3)").bind(email,row.id,JSON.stringify({via:"BOOTSTRAP_ADMINS"})),
      ]);
      return updated.results[0] as Member ?? null;
    }
    return row;
  }
  if (!bootstrapAdmins(env).includes(email)) return null;
  const name = email.split("@")[0];
  const [created] = await db.batch([
    db.prepare("INSERT INTO members (email, name, role) VALUES (?1, ?2, 'admin') RETURNING *").bind(email, name),
    db
      .prepare("INSERT INTO audit_log (actor_email, action, entity, entity_id, detail) VALUES (?1, 'bootstrap_admin', 'member', last_insert_rowid(), ?2)")
      .bind(email, JSON.stringify({ via: "BOOTSTRAP_ADMINS" })),
  ]);
  return (created.results[0] as Member | undefined) ?? null;
}

