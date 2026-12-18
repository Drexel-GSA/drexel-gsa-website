/**
 * POST /api/portal/emails/ai : { email, instruction } -> { email, note }
 * Asks Workers AI to apply the request to the email. The reply is checked in server/email-ai.ts
 * (no made-up links or pictures). Nothing is stored; only that someone used it, for rate limits and the audit log.
 */
import { audit, clientKey, overLimit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { DEFAULT_EMAIL_MODEL, MAX_INSTRUCTION, parseAiEmail, readEmail, systemPrompt } from "../../../../server/email-ai.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  if (!env.AI) throw new HttpError(503, "AI isn't switched on for the portal yet (Workers AI binding \"AI\").");
  if (await overLimit(env.DB, await clientKey(request, env, `email-ai:${data.member.id}`), 60 * 60, 40)) {
    throw new HttpError(429, "That's a lot of AI edits in an hour. Try again later.");
  }
  const body = await readJson(request, 90_000);
  const email = readEmail(body.email);
  if (!email) throw new HttpError(400, "The email couldn't be read.");
  const instruction = typeof body.instruction === "string" ? body.instruction.trim().slice(0, MAX_INSTRUCTION) : "";
  if (!instruction) throw new HttpError(400, "Tell the AI what to change, or paste the details.");

  let reply: unknown;
  try {
    const out = (await env.AI.run(env.EMAIL_AI_MODEL?.trim() || DEFAULT_EMAIL_MODEL, {
      messages: [
        { role: "system", content: systemPrompt() },
        { role: "user", content: `Current email:\n${JSON.stringify(email)}\n\nRequest:\n${instruction}` },
      ],
      max_tokens: 3000,
      temperature: 0.2,
      response_format: { type: "json_object" },
    })) as { response?: unknown };
    reply = out?.response;
  } catch {
    throw new HttpError(503, "The AI is busy right now. Try again in a minute.");
  }
  const result = parseAiEmail(reply, email, instruction);
  if (!result) throw new HttpError(502, "The AI's answer couldn't be used. Try rewording your request.");
  await audit(env.DB, data.member.email, "email_ai", "email", null, { chars: instruction.length, blocks: result.email.blocks.length }).run();
  return json(result);
});
