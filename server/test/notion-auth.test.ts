import assert from "node:assert/strict";
import { test } from "node:test";
import { identify } from "../auth.ts";
import {
  checkState, exchangeCode, NOTION_SESSION_SECONDS, notionLogin, sessionCookieFor, startSignIn, workspaceAllowed,
} from "../notion-auth.ts";

const WS = "1a2b3c4d-0000-4000-8000-123456789abc";
const env = {
  NOTION_OAUTH_CLIENT_ID: "client-id",
  NOTION_OAUTH_CLIENT_SECRET: "client-secret",
  NOTION_SIGNIN_WORKSPACES: WS,
  SESSION_SECRET: "x".repeat(40),
};
const ORIGIN = "https://gsa.example.com";
const cookieValue = (setCookie: string) => setCookie.split(";")[0];

test("Notion sign-in is off unless fully configured", () => {
  assert.equal(notionLogin({}), null);
  assert.equal(notionLogin({ ...env, SESSION_SECRET: "short" }), null);
  assert.equal(notionLogin({ ...env, NOTION_SIGNIN_WORKSPACES: " , " }), null);
  assert.ok(notionLogin(env));
});

test("start sends the person to Notion with a state bound to this browser", async () => {
  const login = notionLogin(env)!;
  const req = new Request(`${ORIGIN}/api/auth/notion/start`);
  const { location, setCookie } = await startSignIn(req, login);
  const url = new URL(location);
  assert.equal(url.origin + url.pathname, "https://api.notion.com/v1/oauth/authorize");
  assert.equal(url.searchParams.get("redirect_uri"), `${ORIGIN}/api/auth/notion/callback`);
  const state = url.searchParams.get("state")!;
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);

  const back = (cookie: string) => new Request(`${ORIGIN}/api/auth/notion/callback`, { headers: { cookie } });
  assert.equal(await checkState(back(cookieValue(setCookie)), login, state), true);
  assert.equal(await checkState(back(cookieValue(setCookie)), login, "other"), false);
  assert.equal(await checkState(back(""), login, state), false);
  assert.equal(await checkState(back(cookieValue(setCookie)), login, state, Date.now() + 11 * 60 * 1000), false);
});

test("code exchange reads the email and workspace, and rejects bot owners", async () => {
  const login = notionLogin(env)!;
  const req = new Request(`${ORIGIN}/api/auth/notion/callback`);
  let sent: RequestInit | undefined;
  const ok = (async (_u: unknown, init?: RequestInit) => {
    sent = init;
    return Response.json({ workspace_id: WS, workspace_name: "GSA", owner: { type: "user", user: { name: "Pat", person: { email: "Pat@Drexel.edu" } } } });
  }) as typeof fetch;
  const who = await exchangeCode(req, login, "c0de", ok);
  assert.equal(who.email, "pat@drexel.edu");
  assert.equal(workspaceAllowed(login, who.workspaceId), true);
  assert.equal(workspaceAllowed(login, "ffff"), false);
  assert.match(String((sent?.headers as Record<string, string>).authorization), /^Basic /);

  const bot = (async () => Response.json({ workspace_id: WS, owner: { type: "workspace" } })) as typeof fetch;
  await assert.rejects(exchangeCode(req, login, "c0de", bot));
  const fail = (async () => new Response("no", { status: 400 })) as typeof fetch;
  await assert.rejects(exchangeCode(req, login, "c0de", fail));
});

test("the session identifies the person; forged, expired or unconfigured sessions don't", async () => {
  const login = notionLogin(env)!;
  const set = await sessionCookieFor(new Request(ORIGIN), login, "pat@drexel.edu");
  const req = (cookie: string) => new Request(`${ORIGIN}/api/portal/me`, { headers: { cookie } });
  assert.deepEqual(await identify(req(cookieValue(set)), env), { email: "pat@drexel.edu", via: "notion" });
  assert.equal(await identify(req(cookieValue(set)), { ...env, SESSION_SECRET: "y".repeat(40) }), null);
  assert.equal(await identify(req(cookieValue(set)), { SESSION_SECRET: env.SESSION_SECRET }), null);
  const later = Date.now() + (NOTION_SESSION_SECONDS + 5) * 1000;
  const { notionSessionEmail } = await import("../notion-auth.ts");
  assert.equal(await notionSessionEmail(req(cookieValue(set)), env, later), null);
  const [body] = cookieValue(set).split("=")[1].split(".");
  assert.equal(await identify(req(`gsa_notion=${body}.AAAA`), env), null);
  // Access still wins when it is configured.
  assert.equal(await identify(req(cookieValue(set)), { ...env, ACCESS_TEAM_DOMAIN: "t.cloudflareaccess.com", ACCESS_AUD: "aud" }), null);
});

test("combined identity providers require explicit opt-in; invalid Access headers never fall back", async () => {
  const login=notionLogin(env)!;
  const cookie=cookieValue(await sessionCookieFor(new Request(ORIGIN),login,"officer@drexel.edu"));
  const cf={...env,ACCESS_TEAM_DOMAIN:"team.cloudflareaccess.com",ACCESS_AUD:"aud"};
  const request=new Request(ORIGIN,{headers:{cookie}});
  assert.equal(await identify(request,cf),null);
  assert.deepEqual(await identify(request,{...cf,PORTAL_ALLOW_NOTION_WITH_ACCESS:"true"}),{email:"officer@drexel.edu",via:"notion"});
  assert.equal(await identify(new Request(ORIGIN,{headers:{cookie,"cf-access-jwt-assertion":"invalid"}}),{...cf,PORTAL_ALLOW_NOTION_WITH_ACCESS:"true"}),null);
  assert.equal(await identify(request,{...env,ACCESS_TEAM_DOMAIN:"team.cloudflareaccess.com"}),null);
});
