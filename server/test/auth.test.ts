import assert from "node:assert/strict";
import { test } from "node:test";
import { identify, verifyAccessJwt } from "../auth.ts";

const TEAM = "gsa-test.cloudflareaccess.com";
const ISS = `https://${TEAM}`;
const AUD = "aud-tag-123";

const b64url = (data: Uint8Array | string) =>
  Buffer.from(typeof data === "string" ? new TextEncoder().encode(data) : data).toString("base64url");

async function makeKey(kid: string) {
  const pair = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid, alg: "RS256", use: "sig" };
  return { pair, jwk };
}

async function sign(privateKey: CryptoKey, kid: string, claims: Record<string, unknown>, alg = "RS256") {
  const head = b64url(JSON.stringify({ alg, kid, typ: "JWT" }));
  const body = b64url(JSON.stringify(claims));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

const now = Math.floor(Date.now() / 1000);
const good = { email: "Officer@Drexel.edu", iss: ISS, aud: [AUD], exp: now + 600, nbf: now - 5, iat: now - 5 };

const key = await makeKey("k1");
const other = await makeKey("k2");
let fetches = 0;
const fetcher = async (url: string) => {
  fetches++;
  assert.equal(url, `${ISS}/cdn-cgi/access/certs`);
  return Response.json({ keys: [key.jwk] });
};
const opts = { teamDomain: TEAM, aud: AUD, fetcher };

test("accepts a valid Access token and lower-cases the email", async () => {
  assert.equal(await verifyAccessJwt(await sign(key.pair.privateKey, "k1", good), opts), "officer@drexel.edu");
});

test("caches the signing keys", async () => {
  const before = fetches;
  await verifyAccessJwt(await sign(key.pair.privateKey, "k1", good), opts);
  assert.equal(fetches, before);
});

test("rejects a token signed by another key", async () => {
  assert.equal(await verifyAccessJwt(await sign(other.pair.privateKey, "k1", good), opts), null);
});

test("rejects an unknown key id after one refetch", async () => {
  const before = fetches;
  assert.equal(await verifyAccessJwt(await sign(other.pair.privateKey, "k2", good), opts), null);
  assert.equal(fetches, before + 1);
});

test("rejects wrong audience, issuer, expiry and not-before", async () => {
  const s = (c: Record<string, unknown>) => sign(key.pair.privateKey, "k1", { ...good, ...c });
  assert.equal(await verifyAccessJwt(await s({ aud: ["someone-else"] }), opts), null);
  assert.equal(await verifyAccessJwt(await s({ iss: "https://evil.cloudflareaccess.com" }), opts), null);
  assert.equal(await verifyAccessJwt(await s({ exp: now - 120 }), opts), null);
  assert.equal(await verifyAccessJwt(await s({ nbf: now + 600 }), opts), null);
  assert.equal(await verifyAccessJwt(await s({ email: undefined }), opts), null);
});

test("accepts a string audience", async () => {
  assert.equal(await verifyAccessJwt(await sign(key.pair.privateKey, "k1", { ...good, aud: AUD }), opts), "officer@drexel.edu");
});

test("accepts any of several configured audiences", async () => {
  const t = await sign(key.pair.privateKey, "k1", good);
  assert.equal(await verifyAccessJwt(t, { ...opts, aud: ["preview-aud", AUD] }), "officer@drexel.edu");
  const req = new Request("https://drexelgsa.pages.dev/api/portal/me", { headers: { "cf-access-jwt-assertion": t } });
  assert.deepEqual(await identify(req, { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: ` preview-aud , ${AUD}` }, fetcher), { email: "officer@drexel.edu", via: "access" });
  assert.equal(await verifyAccessJwt(t, { ...opts, aud: ["preview-aud"] }), null);
});

test("rejects alg=none and tampered payloads", async () => {
  const t = await sign(key.pair.privateKey, "k1", good);
  const [h, , s] = t.split(".");
  const forged = `${h}.${b64url(JSON.stringify({ ...good, email: "admin@drexel.edu" }))}.${s}`;
  assert.equal(await verifyAccessJwt(forged, opts), null);
  const none = `${b64url(JSON.stringify({ alg: "none", kid: "k1" }))}.${b64url(JSON.stringify(good))}.`;
  assert.equal(await verifyAccessJwt(none, opts), null);
  assert.equal(await verifyAccessJwt("not-a-jwt", opts), null);
});

test("identify: Access configured requires the header", async () => {
  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, DEV_AUTH_EMAIL: "dev@drexel.edu" };
  assert.equal(await identify(new Request("http://localhost/api/portal/me"), env, fetcher), null);
  const token = await sign(key.pair.privateKey, "k1", good);
  const req = new Request("https://drexelgsa.pages.dev/api/portal/me", { headers: { "cf-access-jwt-assertion": token } });
  assert.deepEqual(await identify(req, env, fetcher), { email: "officer@drexel.edu", via: "access" });
});

test("identify: dev sign-in works only on localhost", async () => {
  const env = { DEV_AUTH_EMAIL: "dev@drexel.edu" };
  assert.deepEqual(await identify(new Request("http://localhost:8788/api/portal/me"), env), { email: "dev@drexel.edu", via: "dev" });
  const asOther = new Request("http://127.0.0.1:8788/x", { headers: { "x-dev-email": "Other@Drexel.edu" } });
  assert.deepEqual(await identify(asOther, env), { email: "other@drexel.edu", via: "dev" });
  assert.equal(await identify(new Request("https://drexelgsa.pages.dev/api/portal/me"), env), null);
  assert.equal(await identify(new Request("https://x.drexelgsa.pages.dev/api/portal/me", { headers: { "x-dev-email": "a@b.co" } }), env), null);
});

test("identify: nothing configured means nobody is signed in", async () => {
  assert.equal(await identify(new Request("http://localhost/api/portal/me"), {}), null);
});

