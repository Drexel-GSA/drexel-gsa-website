/** Rate limiting, bot checks and the audit log shared by public and portal routes. */
import { HttpError } from "./http.ts";
import type { D1Database, D1PreparedStatement, Env } from "./types.ts";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

async function sha256Hex(s: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A salted hash of the caller's IP for one scope. The raw address is never stored. */
export async function clientKey(request: Request, env: Env, scope: string) {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  return `${scope}:${(await sha256Hex(`${env.RATE_SALT ?? "drexel-gsa"}:${scope}:${ip}`)).slice(0, 32)}`;
}

/**
 * Fixed-window counter in D1, shared by every Cloudflare instance (unlike in-memory counters).
 * Returns true when the caller is over the limit for the current window.
 */
export async function overLimit(db: D1Database, key: string, windowSeconds: number, max: number, nowMs = Date.now()) {
  const windowStart = Math.floor(nowMs / 1000 / windowSeconds) * windowSeconds;
  const row = await db
    .prepare(
      "INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1) " +
        "ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 RETURNING count",
    )
    .bind(key, windowStart)
    .first<{ count: number }>();
  if (Math.random() < 0.02) {
    await db.prepare("DELETE FROM rate_limits WHERE window_start < ?1").bind(windowStart - 86_400).run();
  }
  return (row?.count ?? 0) > max;
}

/** Cloudflare Turnstile check. Without a secret it passes only on localhost, so production fails closed. */
export async function verifyTurnstile(request: Request, env: Env, token: unknown, fetcher: typeof fetch = fetch) {
  const secret = env.TURNSTILE_SECRET?.trim();
  if (!secret) {
    if (LOCAL_HOSTS.has(new URL(request.url).hostname)) return;
    throw new HttpError(503, "This form isn't switched on yet. Please email dsogsa@drexel.edu.");
  }
  if (typeof token !== "string" || !token || token.length > 2048) throw new HttpError(400, "Please complete the human check.");
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) form.append("remoteip", ip);
  const res = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const out = (await res.json().catch(() => ({}))) as { success?: boolean };
  if (!out.success) throw new HttpError(400, "The human check failed. Please try again.");
}

/** An audit entry. Pass entityId = null right after an INSERT in the same batch to record its new id. */
export function audit(
  db: D1Database,
  actor: string,
  action: string,
  entity: string,
  entityId: number | null,
  detail?: Record<string, unknown>,
): D1PreparedStatement {
  const d = detail ? JSON.stringify(detail) : null;
  return entityId === null
    ? db
        .prepare("INSERT INTO audit_log (actor_email, action, entity, entity_id, detail) VALUES (?1, ?2, ?3, last_insert_rowid(), ?4)")
        .bind(actor, action, entity, d)
    : db
        .prepare("INSERT INTO audit_log (actor_email, action, entity, entity_id, detail) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(actor, action, entity, entityId, d);
}

