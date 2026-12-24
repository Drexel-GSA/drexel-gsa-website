import assert from "node:assert/strict";
import test from "node:test";
import { mailerSetup, sendMail } from "../mailer.ts";

test("portal email is off unless switched on with a key and a valid sender", () => {
  assert.equal(mailerSetup({} as any), null);
  assert.equal(mailerSetup({ RESEND_API_KEY: "k", EMAIL_FROM: "GSA <a@b.org>" } as any), null, "needs EMAIL_SEND_ENABLED=true");
  assert.equal(mailerSetup({ EMAIL_SEND_ENABLED: "true", RESEND_API_KEY: "k", EMAIL_FROM: "not an address" } as any), null);
  assert.equal(mailerSetup({ EMAIL_SEND_ENABLED: "true", RESEND_API_KEY: "k", EMAIL_FROM: "GSA <a@b.org>\nBcc: x@y.z" } as any), null);
  assert.equal(mailerSetup({ EMAIL_SEND_ENABLED: "true", RESEND_API_KEY: "k", EMAIL_FROM: "GSA <a@b.org>" } as any)?.from, "GSA <a@b.org>");
});

test("one plain-text email to one person; headers can't be injected", async () => {
  const env = { EMAIL_SEND_ENABLED: "true", RESEND_API_KEY: "k", EMAIL_FROM: "GSA <a@b.org>" } as any;
  let sent: any = null;
  const ok = (async (_u: string, init: RequestInit) => { sent = JSON.parse(String(init.body)); return new Response("{}", { status: 200 }); }) as typeof fetch;
  await sendMail(env, { to: "p@drexel.edu", subject: "Hi\r\nBcc: evil@x.com", text: "Welcome" }, ok);
  assert.deepEqual(sent.to, ["p@drexel.edu"]);
  assert.equal(sent.subject, "Hi Bcc: evil@x.com");
  await assert.rejects(sendMail(env, { to: "a@b.org, c@d.org", subject: "x", text: "y" }, ok));
  await assert.rejects(sendMail(env, { to: "p@drexel.edu", subject: "x", text: "y" }, (async () => new Response("", { status: 422 })) as typeof fetch), /verified/);
});
