import assert from "node:assert/strict";
import { test } from "node:test";
import { canEditOwned, canPublish, docId, imageType, jpegHasExif, pngHasMetadata, sanityConfig } from "../sanity.ts";
import { applyFields, eventFields, eventProblems, imageRef, mergeBoard, slugFor, type SiteProfile } from "../site.ts";
import { loadPair, publish, saveDraft } from "../site-store.ts";
import type { Member } from "../types.ts";

const member = (over: Partial<Member> = {}): Member => ({
  id: 1, email: "a@drexel.edu", name: "A", role: "officer", department: "Student Life", title: null, active: 1,
  offboarded_at: null, created_at: "", updated_at: "", ...over,
});

test("only Communications and admins publish; officers edit their own department", () => {
  assert.equal(canPublish(member()), false);
  assert.equal(canPublish(member({ department: "Communications" })), true);
  assert.equal(canPublish(member({ role: "admin", department: null })), true);
  assert.equal(canEditOwned(member(), "Student Life"), true);
  assert.equal(canEditOwned(member(), "Finance"), false);
  assert.equal(canEditOwned(member(), null), false);
});

test("website editing stays off without the robot key, and odd ids are refused", () => {
  assert.throws(() => sanityConfig({ SANITY_PROJECT_ID: "zqv1zro7" }), /SANITY_WRITE_TOKEN/);
  assert.throws(() => docId("drafts.abc123"));
  assert.throws(() => docId("../x"));
  assert.equal(docId("a1b2c3d4e5"), "a1b2c3d4e5");
});

test("event fields: allow-listed, checked, nothing else gets through", () => {
  const f = eventFields({ title: "  Pop-up ", status: "canceled", registrationUrl: "https://x.example/r", soldOut: false, _id: "evil", body: "x", dates: [{ startsAt: "2027-01-10T15:00:00Z", status: "postponed" }] });
  assert.equal(f.title, "Pop-up");
  assert.equal(f.soldOut, false); // false clears the field when applied
  assert.equal("_id" in f || "body" in f, false);
  assert.equal(f.dates?.[0].status, "postponed");
  assert.throws(() => eventFields({ registrationUrl: "http://x.example" }), /https/);
  assert.throws(() => eventFields({ registrationUrl: "javascript:alert(1)" }), /https/);
  assert.throws(() => eventFields({ status: "deleted" }), /Status/);
  assert.throws(() => eventFields({ title: "a".repeat(121) }), /120/);
  assert.throws(() => eventFields({ startsAt: "soon" }), /date/);
  assert.throws(() => eventFields({ dates: Array(61).fill({}) }), /60/);
});

test("applyFields: null removes, undefined keeps", () => {
  assert.deepEqual(applyFields({ a: 1, b: 2, c: 3 }, { a: null, b: undefined, d: 4 }), { b: 2, c: 3, d: 4 });
});

test("images need a real uploaded asset and a description", () => {
  assert.throws(() => imageRef({ assetId: "image-abc-10x10-jpg" }), /description/);
  assert.throws(() => imageRef({ assetId: "https://evil/x.jpg", alt: "A photo" }), /uploaded/);
  assert.deepEqual(imageRef({ assetId: "image-abc-10x10-jpg", alt: "Students at the pop-up" })?.asset._ref, "image-abc-10x10-jpg");
});

test("publish checks catch what the site needs", () => {
  assert.deepEqual(eventProblems({ title: "T", summary: "S", slug: { current: "t" }, status: "canceled" }), []);
  const p = eventProblems({ title: "T", slug: { current: "t" }, startsAt: "2027-01-02T10:00:00Z", endsAt: "2027-01-02T09:00:00Z", modality: "In person" });
  assert.ok(p.some((x) => /summary/.test(x)) && p.some((x) => /end/.test(x)) && p.some((x) => /location/.test(x)));
  assert.ok(eventProblems({ title: "T", summary: "S", slug: { current: "t" }, dates: [{ status: "scheduled" }] }).some((x) => /Date 1/.test(x)));
});

test("slugs are readable and safe", () => {
  assert.equal(slugFor("Free Produce Pop-up (Jan)!", "2027-01-10T15:00:00Z"), "free-produce-pop-up-jan-2027-01-10");
  assert.equal(slugFor("Café ☕"), "cafe");
});

test("file checks: real type, and photos with camera data are refused", () => {
  const jpegExif = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0, 0, 0xff, 0xda]);
  const jpegClean = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xda]);
  assert.equal(imageType(jpegClean), "image/jpeg");
  assert.equal(jpegHasExif(jpegExif), true);
  assert.equal(jpegHasExif(jpegClean), false);
  assert.equal(imageType(new TextEncoder().encode("<svg onload=x>")), null);
  const png = (chunk: string) => {
    const head = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const c = [0, 0, 0, 0, ...new TextEncoder().encode(chunk), 0, 0, 0, 0];
    const end = [0, 0, 0, 0, ...new TextEncoder().encode("IEND"), 0, 0, 0, 0];
    return new Uint8Array([...head, ...c, ...end]);
  };
  assert.equal(imageType(png("IDAT")), "image/png");
  assert.equal(pngHasMetadata(png("eXIf")), true);
  assert.equal(pngHasMetadata(png("IDAT")), false);
});

test("board sync keeps Studio entries, replaces portal ones, drops people who left or are hidden", () => {
  const prof = (id: number, over: Partial<SiteProfile> = {}): SiteProfile => ({
    member_id: id, name: `P${id}`, show: 1, position: "Chair", site_department: "Finance", bio: null, headshot_asset: null, headshot_alt: null, sort: id, ...over,
  });
  const existing = [
    { _key: "studio1", name: "Kept", role: "President" },
    { _key: "portal-2", name: "P2", role: "Old title" },
    { _key: "portal-3", name: "P3", role: "Chair" },
  ];
  const r = mergeBoard(existing, [prof(2), prof(3, { show: 0 }), prof(4, { headshot_asset: "image-a-1x1-jpg", headshot_alt: "Photo of P4" })]);
  assert.deepEqual(r.members.map((m) => m._key), ["studio1", "portal-2", "portal-4"]);
  assert.deepEqual(r.added, ["P4"]);
  assert.deepEqual(r.removed, ["P3"]);
  assert.deepEqual(r.updated, ["P2"]);
  assert.equal(r.members[2].headshot?.alt, "Photo of P4");
  assert.equal(JSON.stringify(r.members).includes("@"), false);
});

// ---- Store against a fake Sanity ---------------------------------------------------------------------

function fakeSanity(docs: Record<string, Record<string, unknown>>) {
  const sent: unknown[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    assert.equal((init?.headers as Record<string, string>).authorization, "Bearer tok");
    const u = new URL(url);
    if (u.pathname.includes("/data/query/")) {
      return Response.json({ result: { draft: docs[JSON.parse(u.searchParams.get("$d")!)] ?? null, published: docs[JSON.parse(u.searchParams.get("$p")!)] ?? null } });
    }
    const body = JSON.parse(String(init!.body));
    sent.push(body);
    return Response.json({ transactionId: "t", results: [] });
  }) as unknown as typeof fetch;
  return { c: sanityConfig({ SANITY_PROJECT_ID: "zqv1zro7", SANITY_WRITE_TOKEN: "tok" }, fetcher), sent };
}

const db = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }), first: async () => null, run: async () => ({}) }) }), batch: async () => [] } as never;

test("saving creates a draft from the live version, or patches the existing draft with its revision", async () => {
  const live = { _id: "ev1abc", _type: "event", _rev: "r1", title: "Old", summary: "S", body: [{ x: 1 }] };
  let s = fakeSanity({ ev1abc: live });
  await saveDraft(s.c, await loadPair(s.c, "ev1abc"), "ev1abc", "event", { title: "New", soldOut: null }, "r1");
  const create = (s.sent[0] as { mutations: { create: Record<string, unknown> }[] }).mutations[0].create;
  assert.equal(create._id, "drafts.ev1abc");
  assert.equal(create.title, "New");
  assert.deepEqual(create.body, [{ x: 1 }]);
  assert.equal("_rev" in create, false);

  s = fakeSanity({ ev1abc: live, "drafts.ev1abc": { ...live, _id: "drafts.ev1abc", _rev: "d1" } });
  await saveDraft(s.c, await loadPair(s.c, "ev1abc"), "ev1abc", "event", { title: "Newer", cost: null }, "d1");
  const patch = (s.sent[0] as { mutations: { patch: Record<string, unknown> }[] }).mutations[0].patch;
  assert.deepEqual(patch, { id: "drafts.ev1abc", ifRevisionID: "d1", set: { title: "Newer" }, unset: ["cost"] });

  await assert.rejects(saveDraft(s.c, await loadPair(s.c, "ev1abc"), "ev1abc", "event", { title: "x" }, "stale"), /changed/);
  await assert.rejects(saveDraft(s.c, await loadPair(s.c, "ev1abc"), "ev1abc", "boardTerm", { title: "x" }, null), /kind/);
});

test("publishing: publishers only, needs a clean draft, one transaction", async () => {
  const draft = { _id: "drafts.ev1abc", _type: "event", _rev: "d1", title: "T", summary: "S", slug: { current: "t" }, status: "canceled" };
  const s = fakeSanity({ "drafts.ev1abc": draft });
  const pair = await loadPair(s.c, "ev1abc");
  await assert.rejects(publish(s.c, db, member(), pair, "d1"), /Only Communications/);
  await assert.rejects(publish(s.c, db, member({ role: "admin" }), pair, "old"), /changed/);
  await publish(s.c, db, member({ role: "admin" }), pair, "d1");
  const m = (s.sent[0] as { mutations: Record<string, Record<string, unknown>>[] }).mutations;
  assert.equal(m[0].createOrReplace._id, "ev1abc");
  assert.deepEqual(m[1], { delete: { id: "drafts.ev1abc" } });
  const bad = fakeSanity({ "drafts.ev2abc": { ...draft, _id: "drafts.ev2abc", summary: undefined } });
  await assert.rejects(publish(bad.c, db, member({ role: "admin" }), await loadPair(bad.c, "ev2abc"), null), /Summary/);
});

test("the default fetch is called unbound (Cloudflare throws Illegal invocation otherwise)", async () => {
  const real = globalThis.fetch;
  let self: unknown = "unset";
  globalThis.fetch = function (this: unknown) {
    self = this;
    return Promise.resolve(Response.json({ result: { draft: null, published: null } }));
  } as typeof fetch;
  try {
    const c = sanityConfig({ SANITY_PROJECT_ID: "zqv1zro7", SANITY_WRITE_TOKEN: "tok" });
    await loadPair(c, "ev1abc");
    assert.notEqual(self, c);
  } finally {
    globalThis.fetch = real;
  }
});
