import assert from "node:assert/strict";
import { test } from "node:test";
import { identify } from "../auth.ts";
import { checkPassword, createSession, passwordLogin, SESSION_SECONDS, sessionCookie, sessionEmail } from "../session.ts";

const env = { PORTAL_LOGIN_EMAIL: "Admin@drexel.edu", PORTAL_LOGIN_PASSWORD: "correct-horse-battery", SESSION_SECRET: "s".repeat(40) };
const URL_ = "https://gsa.example.com/api/portal/me";
const req = (token: string) => new Request(URL_, { headers: { cookie: `other=1; gsa_session=${token}` } });

test("password login is off unless fully and strongly configured, and off with Access", () => {
  assert.equal(passwordLogin({}), null);
  assert.equal(passwordLogin({ ...env, PORTAL_LOGIN_PASSWORD: "short" }), null);
  assert.equal(passwordLogin({ ...env, SESSION_SECRET: "short" }), null);
  assert.equal(passwordLogin({ ...env, ACCESS_TEAM_DOMAIN: "t.cloudflareaccess.com" }), null);
  assert.equal(passwordLogin(env)?.email, "admin@drexel.edu");
});

test("password check needs the right email and password", async () => {
  const login = passwordLogin(env)!;
  assert.equal(await checkPassword(login, " ADMIN@drexel.edu", env.PORTAL_LOGIN_PASSWORD), true);
  assert.equal(await checkPassword(login, "admin@drexel.edu", "wrong"), false);
  assert.equal(await checkPassword(login, "other@drexel.edu", env.PORTAL_LOGIN_PASSWORD), false);
});

test("session works on a public host; missing, tampered, expired or old-password sessions don't", async () => {
  const token = await createSession(passwordLogin(env)!);
  assert.deepEqual(await identify(req(token), env), { email: "admin@drexel.edu", via: "password" });
  assert.equal(await identify(new Request(URL_), env), null);
  const [, sig] = token.split(".");
  const forged = btoa(JSON.stringify({ email: "admin@drexel.edu", exp: 9999999999 })).replace(/=+$/, "");
  assert.equal(await sessionEmail(req(`${forged}.${sig}`), env), null);
  assert.equal(await sessionEmail(req("%%%.%%%"), env), null);
  assert.equal(await sessionEmail(req(token), env, Date.now() + (SESSION_SECONDS + 1) * 1000), null);
  assert.equal(await sessionEmail(req(token), { ...env, PORTAL_LOGIN_PASSWORD: "a-brand-new-password" }), null);
});

test("the cookie is HttpOnly, SameSite and Secure on a public host", () => {
  assert.match(sessionCookie(new Request(URL_), "x"), /HttpOnly; SameSite=Strict; Max-Age=43200; Secure$/);
  assert.match(sessionCookie(new Request(URL_), ""), /Max-Age=0/);
});

