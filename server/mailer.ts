/**
 * Optional email sending from the portal, through Resend (https://resend.com). Off until all three are set:
 *   EMAIL_SEND_ENABLED = "true"
 *   RESEND_API_KEY     (a secret: `npx wrangler pages secret put RESEND_API_KEY`)
 *   EMAIL_FROM         e.g. "Drexel GSA <board@yourdomain.org>", on a domain verified in Resend.
 * A drexel.edu address can't be verified by us, so this waits for the GSA's own domain. Until then the portal
 * keeps preparing emails for people to send from their own mail.
 */
import type { Env } from "./types.ts";

const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$/i;

export function mailerSetup(env: Env) {
  const key = env.EMAIL_SEND_ENABLED === "true" ? env.RESEND_API_KEY?.trim() : undefined;
  const from = env.EMAIL_FROM?.trim();
  if (!key || !from || /[\r\n]/.test(from)) return null;
  const address = from.match(/<([^>]+)>$/)?.[1] ?? from;
  if (!EMAIL.test(address)) return null;
  return { key, from, replyTo: env.EMAIL_REPLY_TO?.trim() && EMAIL.test(env.EMAIL_REPLY_TO.trim()) ? env.EMAIL_REPLY_TO.trim() : null };
}

export type Mail = { to: string; subject: string; text: string };

/** Sends one plain-text email to one person. Throws with a readable reason when it isn't sent. */
export async function sendMail(env: Env, mail: Mail, fetcher: typeof fetch = fetch): Promise<void> {
  const setup = mailerSetup(env);
  if (!setup) throw new Error("Sending email from the portal isn't set up.");
  if (!EMAIL.test(mail.to)) throw new Error(`${mail.to} isn't an email address.`);
  const subject = mail.subject.replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  if (!subject || !mail.text.trim()) throw new Error("The email needs a subject and a message.");
  const res = await fetcher("https://api.resend.com/emails", {
    method: "POST", redirect: "manual",
    headers: { authorization: `Bearer ${setup.key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: setup.from, to: [mail.to], subject, text: mail.text.slice(0, 20000), ...(setup.replyTo ? { reply_to: setup.replyTo } : {}) }),
  }).catch(() => null);
  if (!res) throw new Error("The email service couldn't be reached.");
  if (res.ok) return;
  if (res.status === 401 || res.status === 403) throw new Error("The email service didn't accept the key or the sending address.");
  if (res.status === 422) throw new Error("The email service refused this message (check the sending domain is verified).");
  if (res.status === 429) throw new Error("Too many emails at once. Try the rest in a minute.");
  throw new Error(`The email service answered with an error (${res.status}).`);
}
