/**
 * POST /api/apply : the public application to join the GSA board (the /apply/ page). Multipart form data, with an
 * optional resume (PDF up to 5 MB, kept in R2 under applications/). Protected like the request form: Turnstile, a
 * honeypot field and a per-network limit. Someone who applies again while their application is still new replaces it.
 */
import { audit, clientKey, overLimit, verifyTurnstile } from "../../server/guard.ts";
import { assertSameOrigin, errorResponse, HttpError, json } from "../../server/http.ts";
import { sniff } from "../../server/profile.ts";
import type { Context, Env } from "../../server/types.ts";
import { parseApplication, RESUME_MAX } from "../../web/components/portal/apply-rules.ts";

const LIMIT = { windowSeconds: 3600, max: 5 };

export async function onRequestPost({ request, env }: Context<Env>): Promise<Response> {
  try {
    if (!env.DB) return json({ error: "Applications aren't switched on yet. Please email dsogsa@drexel.edu." }, 503);
    assertSameOrigin(request);
    if (Number(request.headers.get("content-length") ?? 0) > RESUME_MAX + 100_000) throw new HttpError(413, "That's too large. The resume must be a PDF under 5 MB.");
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new HttpError(400, "The form couldn't be read. Please try again.");
    }
    const fields: Record<string, unknown> = {};
    for (const [k, v] of form.entries()) if (typeof v === "string") fields[k] = v;

    // Bots fill every field; people never see this one.
    if (typeof fields.website === "string" && fields.website.trim()) return json({ ok: true }, 202);
    if (await overLimit(env.DB, await clientKey(request, env, "apply"), LIMIT.windowSeconds, LIMIT.max)) {
      throw new HttpError(429, "Too many applications from your network. Please try again in an hour.");
    }
    await verifyTurnstile(request, env, fields.turnstile_token);

    let a;
    try {
      a = parseApplication(fields);
    } catch (e) {
      throw new HttpError(400, e instanceof Error ? e.message : "Please check the form.");
    }

    const resume = form.get("resume");
    let upload: { key: string; name: string; bytes: Uint8Array } | null = null;
    if (resume && typeof resume !== "string" && resume.size > 0) {
      if (!env.TRAINING) throw new HttpError(409, "Resumes can't be uploaded yet. Send the form without one, and bring it to the interview.");
      if (resume.size > RESUME_MAX) throw new HttpError(413, "The resume must be a PDF under 5 MB.");
      const bytes = new Uint8Array(await resume.arrayBuffer());
      if (sniff(bytes) !== "application/pdf") throw new HttpError(415, "The resume must be a PDF.");
      const name = resume.name.replace(/[\u0000-\u001f\u007f/\\]/g, "").slice(0, 120) || "resume.pdf";
      upload = { key: `applications/${crypto.randomUUID()}.pdf`, name, bytes };
    }

    const open = await env.DB.prepare("SELECT id, status, resume_key FROM applications WHERE email = ?1 AND status IN ('new', 'invited', 'interviewed', 'nominated') ORDER BY id DESC")
      .bind(a.email)
      .first<{ id: number; status: string; resume_key: string | null }>();
    if (open && open.status !== "new") throw new HttpError(409, "Your application is already with the board, so it can't be changed here. Email dsogsa@drexel.edu with anything to add.");
    if (upload) await env.TRAINING!.put(upload.key, upload.bytes, { httpMetadata: { contentType: "application/pdf" } });

    const values = [a.name, a.email, a.program, a.department, a.second_choice, a.role_interest, JSON.stringify(a.answers), a.eligible_confirmed ? 1 : 0, upload?.key ?? null, upload?.name ?? null, upload ? "application/pdf" : null];
    if (open) {
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE applications SET name = ?2, email = ?3, program = ?4, department = ?5, second_choice = ?6, role_interest = ?7, answers = ?8, eligible_confirmed = ?9, " +
            "resume_key = COALESCE(?10, resume_key), resume_name = COALESCE(?11, resume_name), resume_type = COALESCE(?12, resume_type), updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1",
        ).bind(open.id, ...values),
        audit(env.DB, "apply page", "update", "application", open.id),
      ]);
      if (upload && open.resume_key) await env.TRAINING!.delete(open.resume_key);
      return json({ ok: true, updated: true });
    }
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO applications (name, email, program, department, second_choice, role_interest, answers, eligible_confirmed, resume_key, resume_name, resume_type) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
      ).bind(...values),
      audit(env.DB, "apply page", "submit", "application", null, { department: a.department }),
    ]);
    return json({ ok: true }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}

export function onRequestGet(): Response {
  return json({ error: "Use POST." }, 405);
}
