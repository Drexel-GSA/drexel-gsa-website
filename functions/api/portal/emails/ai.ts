/**
 * POST /api/portal/emails/ai : { email, instruction } -> { email, note }
 * Asks Workers AI to apply the request to the email. The reply is checked in server/email-ai.ts
 * (no made-up links or pictures). Nothing is stored; only that someone used it, for rate limits and the audit log.
 */
import { audit, clientKey, overLimit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson } from "../../../../server/http.ts";
import { examplesText, pickExamples } from "../../../../server/email-examples.ts";
import { DEFAULT_EMAIL_MODEL, EMAIL_SCHEMA, monthRange, websiteContext, websiteEvents, MAX_INSTRUCTION, parseAiEmail, readEmail, systemPrompt } from "../../../../server/email-ai.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  if (!env.AI) throw new HttpError(503, "AI isn't switched on for the portal yet (Workers AI binding \"AI\").");
  if (await overLimit(env.DB, await clientKey(request, env, `email-ai:${data.member.id}`), 60 * 60, 40)) {
    throw new HttpError(429, "That's a lot of AI edits in an hour. Try again later.");
  }
  const body = await readJson(request, 90_000);
  const email = readEmail(body.email);
  if (!email) throw new HttpError(400, "The email couldn't be read.");
  const month = typeof body.month === "string" ? body.month : "";
  const range = month ? monthRange(month) : null;
  if (month && !range) throw new HttpError(400, "Pick a month.");
  let instruction = typeof body.instruction === "string" ? body.instruction.trim().slice(0, MAX_INSTRUCTION) : "";
  if (range) {
    instruction = `Make the ${range.label} monthly newsletter from the WEBSITE EVENTS below (they are all the GSA events published for that month). Use the newsletter template, give every event its own section, and start fresh (replace the current content).${instruction ? `\n\nExtra notes from the person:\n${instruction}` : ""}`;
  }
  if (!instruction) throw new HttpError(400, "Tell the AI what to change, or paste the details.");

  // The GSA's published website events, so the AI can fill in details the notes left out.
  let site = { text: "", links: [] as string[], images: [] as string[] };
  let found: string[] = [];
  try {
    const events = await websiteEvents(env, new Date(), range ? month : undefined);
    found = events.map((e) => e.title);
    site = websiteContext(events);
  } catch {
    if (range) throw new HttpError(502, "The website's events couldn't be loaded. Try again in a minute.");
    // The website being unreachable shouldn't stop the email; the AI just has less to go on.
  }
  if (range && !found.length) throw new HttpError(404, `There are no published website events in ${range.label} yet. Add them in Website → Events, or paste your notes instead.`);
  const messages = [
    { role: "system", content: systemPrompt(new Date(), examplesText(pickExamples(instruction))) },
    { role: "user", content: `Current email:\n${JSON.stringify(email)}\n\nWEBSITE EVENTS (published on the GSA website):\n${site.text || "(none found)"}\n\nRequest:\n${instruction}` },
  ];
  const model = env.EMAIL_AI_MODEL?.trim() || DEFAULT_EMAIL_MODEL;
  const ai = env.AI;
  // First try with a fixed JSON shape; if that answer can't be used, try once more as plain text.
  const attempts = [{ response_format: { type: "json_schema", json_schema: EMAIL_SCHEMA } }, {}];
  let result: ReturnType<typeof parseAiEmail> = null;
  let busy = 0;
  for (const extra of attempts) {
    try {
      const out = (await ai.run(model, { messages, max_tokens: 6000, temperature: 0.4, ...extra })) as { response?: unknown };
      result = parseAiEmail(out?.response, email, instruction, site);
      if (result) break;
    } catch {
      busy++;
    }
  }
  if (!result && busy === attempts.length) throw new HttpError(503, "The AI is busy right now. Try again in a minute.");
  if (!result) throw new HttpError(502, "The AI's answer couldn't be used. Try a shorter request, or split it into two.");
  await audit(env.DB, data.member.email, "email_ai", "email", null, { chars: instruction.length, blocks: result.email.blocks.length }).run();
  return json({ ...result, events: range ? found : undefined });
});
