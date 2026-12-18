/**
 * Password sign-in for a self-hosted or test copy of the portal, where Cloudflare Access isn't set up.
 * One account (PORTAL_LOGIN_EMAIL / PORTAL_LOGIN_PASSWORD), a signed HttpOnly cookie, nothing stored.
 * Off unless all three settings are present, and always off once ACCESS_* is configured.
 * Create or change the password with `npm run portal:password`.
 */
import type { Env } from "./types.ts";

export const SESSION_COOKIE = "gsa_session";
export const SESSION_SECONDS = 12 * 60 * 60;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const enc = new TextEncoder();

type Login = { email: string; password: string; secret: string };

export function passwordLogin(env: Env): Login | null {
  if (env.ACCESS_TEAM_DOMAIN?.trim() || env.ACCESS_AUD?.trim()) return null;
  const email = env.PORTAL_LOGIN_EMAIL?.trim().toLowerCase() ?? "";
  const password = env.PORTAL_LOGIN_PASSWORD ?? "";
  const secret = env.SESSION_SECRET ?? "";
  // Refuse weak settings instead of running with them.
  return email.includes("@") && password.length >= 16 && secret.length >= 32 ? { email, password, secret } : null;
}

const toB64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

/** The password is part of the key, so changing it signs everyone out. */
const hmacKey = (l: Login) =>
  crypto.subtle.importKey("raw", enc.encode(`${l.secret}\n${l.password}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

/** Checks both fields in constant time. */
export async function checkPassword(login: Login, email: string, password: string) {
  const key = await hmacKey(login);
  const expected = await crypto.subtle.sign("HMAC", key, enc.encode(`login\n${login.email}\n${login.password}`));
  return crypto.subtle.verify("HMAC", key, expected, enc.encode(`login\n${email.trim().toLowerCase()}\n${password}`));
}

export async function createSession(login: Login, now = Date.now()) {
  const body = toB64url(enc.encode(JSON.stringify({ email: login.email, exp: Math.floor(now / 1000) + SESSION_SECONDS })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(login), enc.encode(`session\n${body}`));
  return `${body}.${toB64url(new Uint8Array(sig))}`;
}

/** The signed-in email from the session cookie, or null. */
export async function sessionEmail(request: Request, env: Env, now = Date.now()): Promise<string | null> {
  const login = passwordLogin(env);
  if (!login) return null;
  const cookie = (request.headers.get("cookie") ?? "").split(";").map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  const [body, sig, extra] = cookie?.slice(SESSION_COOKIE.length + 1).split(".") ?? [];
  if (!body || !sig || extra !== undefined) return null;
  try {
    if (!(await crypto.subtle.verify("HMAC", await hmacKey(login), fromB64url(sig), enc.encode(`session\n${body}`)))) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(body))) as { email?: unknown; exp?: unknown };
    if (typeof claims.exp !== "number" || claims.exp * 1000 <= now) return null;
    return claims.email === login.email ? login.email : null;
  } catch {
    return null;
  }
}

export function sessionCookie(request: Request, value: string) {
  const secure = LOCAL_HOSTS.has(new URL(request.url).hostname) ? "" : "; Secure";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value ? SESSION_SECONDS : 0}${secure}`;
}

