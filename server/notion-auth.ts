/**
 * "Sign in with Notion" for the board portal.
 *
 * Flow: /api/auth/notion/start sends the person to Notion's consent screen with a one-time state value.
 * Notion sends them back to /api/auth/notion/callback with a code; we swap the code for the signed-in
 * person's email and workspace, keep nothing from Notion, and set a signed HttpOnly session cookie.
 *
 * Who gets in: the Notion workspace must be one listed in NOTION_SIGNIN_WORKSPACES (the GSA workspace),
 * AND the email must be an active member on the portal roster (checked by the caller on every request).
 *
 * On when NOTION_OAUTH_CLIENT_ID, NOTION_OAUTH_CLIENT_SECRET, NOTION_SIGNIN_WORKSPACES and a SESSION_SECRET
 * of at least 32 characters are all set. Cloudflare Access, when configured, still takes precedence.
 */
import type { Env } from "./types.ts";

export const NOTION_COOKIE = "gsa_notion";
export const STATE_COOKIE = "gsa_notion_state";
export const NOTION_SESSION_SECONDS = 12 * 60 * 60;
const STATE_SECONDS = 10 * 60;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const enc = new TextEncoder();

export type NotionLogin = { clientId: string; clientSecret: string; workspaces: string[]; secret: string; apiUrl: string };

const norm = (id: string) => id.trim().toLowerCase().replace(/-/g, "");

export function notionLogin(env: Env): NotionLogin | null {
  const clientId = env.NOTION_OAUTH_CLIENT_ID?.trim() ?? "";
  const clientSecret = env.NOTION_OAUTH_CLIENT_SECRET?.trim() ?? "";
  const workspaces = (env.NOTION_SIGNIN_WORKSPACES ?? "").split(",").map(norm).filter(Boolean);
  const secret = env.SESSION_SECRET ?? "";
  if (!clientId || !clientSecret || !workspaces.length || secret.length < 32) return null;
  return { clientId, clientSecret, workspaces, secret, apiUrl: (env.NOTION_API_URL ?? "https://api.notion.com").replace(/\/$/, "") };
}

const toB64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", enc.encode(`notion\n${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

async function sign(secret: string, purpose: string, claims: Record<string, unknown>) {
  const body = toB64url(enc.encode(JSON.stringify(claims)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(`${purpose}\n${body}`));
  return `${body}.${toB64url(new Uint8Array(sig))}`;
}

async function verify(secret: string, purpose: string, token: string | undefined, now: number) {
  const [body, sig, extra] = token?.split(".") ?? [];
  if (!body || !sig || extra !== undefined) return null;
  try {
    if (!(await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64url(sig), enc.encode(`${purpose}\n${body}`)))) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(body))) as Record<string, unknown>;
    return typeof claims.exp === "number" && claims.exp * 1000 > now ? claims : null;
  } catch {
    return null;
  }
}

export function readCookie(request: Request, name: string) {
  const hit = (request.headers.get("cookie") ?? "").split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return hit?.slice(name.length + 1);
}

function cookie(request: Request, name: string, value: string, maxAge: number, sameSite: "Lax" | "Strict") {
  const secure = LOCAL_HOSTS.has(new URL(request.url).hostname) ? "" : "; Secure";
  return `${name}=${value}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${value ? maxAge : 0}${secure}`;
}

export const redirectUri = (request: Request) => `${new URL(request.url).origin}/api/auth/notion/callback`;

/** Start: a random state, bound to this browser by a short-lived cookie. Lax so it survives the trip back from Notion. */
export async function startSignIn(request: Request, login: NotionLogin, now = Date.now()) {
  const nonce = toB64url(crypto.getRandomValues(new Uint8Array(24)));
  const state = await sign(login.secret, "state", { n: nonce, exp: Math.floor(now / 1000) + STATE_SECONDS });
  const url = new URL(`${login.apiUrl}/v1/oauth/authorize`);
  url.searchParams.set("client_id", login.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("owner", "user");
  url.searchParams.set("redirect_uri", redirectUri(request));
  url.searchParams.set("state", nonce);
  return { location: url.toString(), setCookie: cookie(request, STATE_COOKIE, state, STATE_SECONDS, "Lax") };
}

/** The returned state must match the one this browser was given, and not be expired. */
export async function checkState(request: Request, login: NotionLogin, returned: string | null, now = Date.now()) {
  if (!returned) return false;
  const claims = await verify(login.secret, "state", readCookie(request, STATE_COOKIE), now);
  return !!claims && claims.n === returned;
}

export const clearState = (request: Request) => cookie(request, STATE_COOKIE, "", 0, "Lax");

export type NotionWho = { email: string; name: string; workspaceId: string; workspaceName: string };

/** Swap the one-time code for who signed in. The access token is used for nothing and never stored. */
export async function exchangeCode(request: Request, login: NotionLogin, code: string, fetcher: typeof fetch = fetch): Promise<NotionWho> {
  const res = await fetcher(`${login.apiUrl}/v1/oauth/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${login.clientId}:${login.clientSecret}`)}`,
      "content-type": "application/json",
      "notion-version": "2022-06-28",
    },
    body: JSON.stringify({ grant_type: "authorization_code", code, redirect_uri: redirectUri(request) }),
  });
  if (!res.ok) throw new Error(`Notion sign-in failed (${res.status}).`);
  const data = (await res.json()) as {
    workspace_id?: string; workspace_name?: string;
    owner?: { type?: string; user?: { name?: string; person?: { email?: string } } };
  };
  const email = data.owner?.type === "user" ? data.owner.user?.person?.email?.trim().toLowerCase() : undefined;
  if (!email || !email.includes("@")) throw new Error("Notion didn't share an email for this account.");
  return { email, name: data.owner?.user?.name ?? "", workspaceId: data.workspace_id ?? "", workspaceName: data.workspace_name ?? "" };
}

export const workspaceAllowed = (login: NotionLogin, workspaceId: string) => login.workspaces.includes(norm(workspaceId));

export async function sessionCookieFor(request: Request, login: NotionLogin, email: string, now = Date.now()) {
  const value = await sign(login.secret, "session", { email, exp: Math.floor(now / 1000) + NOTION_SESSION_SECONDS });
  return cookie(request, NOTION_COOKIE, value, NOTION_SESSION_SECONDS, "Lax");
}

export const clearNotionSession = (request: Request) => cookie(request, NOTION_COOKIE, "", 0, "Lax");

/** The signed-in email from the Notion session cookie, or null. */
export async function notionSessionEmail(request: Request, env: Env, now = Date.now()) {
  const login = notionLogin(env);
  if (!login) return null;
  const claims = await verify(login.secret, "session", readCookie(request, NOTION_COOKIE), now);
  return typeof claims?.email === "string" && claims.email.includes("@") ? claims.email : null;
}
