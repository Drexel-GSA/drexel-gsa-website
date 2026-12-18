import type { Context, Member, PortalContext } from "./types.ts";

/** An error whose message is safe to show to the person who made the request. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const baseHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: baseHeaders });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) return json({ error: err.message }, err.status);
  console.error("Unhandled error", err);
  return json({ error: "Something went wrong. Please try again." }, 500);
}

/** Reads a JSON object body, refusing other content types and oversized bodies. */
export async function readJson(request: Request, maxBytes = 20_000): Promise<Record<string, unknown>> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    throw new HttpError(415, "Send JSON.");
  }
  const raw = await request.text();
  if (raw.length > maxBytes) throw new HttpError(413, "That request is too large.");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "That request isn't valid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "Send a JSON object.");
  return body as Record<string, unknown>;
}

/** Browsers send Origin on cross-site writes; refuse any write whose Origin is another site. */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) throw new HttpError(403, "Not allowed.");
}

export function requireAdmin(member: Member) {
  if (member.role !== "admin") throw new HttpError(403, "Only portal admins can do that.");
}

export function idParam(ctx: Context<unknown, unknown>, name = "id"): number {
  const raw = ctx.params[name];
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, "Not found.");
  return id;
}

type Handler = (ctx: PortalContext) => Promise<Response>;

/** Wraps a portal route: turns thrown HttpErrors into JSON responses. */
export function portal(handler: Handler) {
  return async (ctx: PortalContext) => {
    try {
      return await handler(ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

