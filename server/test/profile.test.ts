import assert from "node:assert/strict";
import { test } from "node:test";
import { readGraduation } from "../../web/components/portal/profile-fields.ts";
import { fetchNotionFile, getPage, listTeam, plan, toPerson, type Known, type NotionPage } from "../notion.ts";
import { readProfile, sniff } from "../profile.ts";

const SOURCE = "00000000-0000-4000-8000-000000000001";
const env = { NOTION_TOKEN: "ntn_test", NOTION_TEAM_SOURCE: SOURCE };
const t = (s: string) => [{ plain_text: s }];
const page = (over: NotionPage["properties"] = {}, id = "a".repeat(32)): NotionPage => ({
  id,
  parent: { data_source_id: SOURCE },
  properties: {
    "First name": { type: "title", title: t("Ana ") },
    "Last name": { type: "rich_text", rich_text: t("Sample") },
    "Full name": { type: "rich_text", rich_text: t("Ana Sample") },
    Email: { type: "email", email: "Ana@Example.com" },
    Department: { type: "rich_text", rich_text: t("School of Engineering / Robotics") },
    GSA_Department: { type: "select", select: { name: "executive board" } },
    Role: { type: "rich_text", rich_text: t("President") },
    Level: { type: "select", select: { name: "PhD" } },
    Graduation: { type: "rich_text", rich_text: t("June 2028") },
    Number: { type: "number", number: 2155550123 },
    "Co-op": { type: "select", select: { name: "Yes Fall/Winter" } },
    "Shirt Size": { type: "multi_select", multi_select: [{ name: "M" }] },
    "Fav Cuisine": { type: "multi_select", multi_select: [{ name: "Thai" }, { name: "Italian" }] },
    DOB: { type: "date", date: { start: "1999-02-03" } },
    Status: { type: "select", select: { name: "Active" } },
    Headshot: { type: "files", files: [{ name: "a.png", type: "file", file: { url: "https://prod-files.s3.us-west-2.amazonaws.com/a.png" } }] },
    Resume: { type: "files", files: [] },
    ...over,
  },
});
const known = (over: Partial<Known> = {}): Known => ({ id: 1, name: "Ana Sample", email: "ana@example.com", department: "Executive", title: "President", active: 1, notion_page_id: null, photo: null, resume: null, ...over });

test("graduation is read as a term, however it is written", () => {
  const read = ["Spring 2027", "June 2029", "06/2027", "2027-12", "fall 2028", "Winter 2027", "soon", "2027", "13/2027"].map(readGraduation);
  assert.deepEqual(read, ["Spring 2027", "Spring 2029", "Spring 2027", "Fall 2027", "Fall 2028", "Winter 2027", null, null, null]);
});

test("a Notion row becomes a person", () => {
  const p = toPerson(page());
  assert.deepEqual([p.name, p.email, p.department, p.title, p.photo, p.resume, p.notes], ["Ana Sample", "ana@example.com", "Executive", "President", true, false, []]);
  assert.deepEqual(p.profile, { first_name: "Ana", last_name: "Sample", college: "School of Engineering / Robotics", level: "PhD", graduation: "Spring 2028", phone: "(215) 555-0123", coop: "Fall/Winter", cuisine: "Thai, Italian", shirt: "M" });
});

test("long bios keep their paragraphs, and a cut is reported", () => {
  const bio = (s: string) => toPerson(page({ "Short Bio": { type: "rich_text", rich_text: t(s) } }));
  const real = `${"a".repeat(900)}  b \n\n\n${"c".repeat(900)}`;
  assert.equal(bio(real).profile.bio, `${"a".repeat(900)} b\n\n${"c".repeat(900)}`);
  assert.deepEqual(bio(real).notes, []);
  const long = bio("d".repeat(2500));
  assert.equal(long.profile.bio?.length, 2000);
  assert.match(long.notes.join(), /end was left out/);
});

test("values that can't be read are reported, not guessed", () => {
  const p = toPerson(page({ Graduation: { type: "rich_text", rich_text: t("not sure") } }));
  assert.equal(p.profile.graduation, undefined);
  assert.match(p.notes[0], /Expected graduation “not sure”/);
});

test("import plan: add, match, skip", () => {
  const p = toPerson(page());
  assert.equal(plan(p, []).action, "add");
  assert.equal(plan(p, [known()]).action, "update");
  assert.equal(plan(p, [known({ ...p.profile, photo: "v" })]).action, "same");
  assert.equal(plan(p, [known({ email: "admin@example.com" })]).match?.id, 1, "same name, other email");
  assert.equal(plan(p, [known({ active: 0 })]).action, "skip");
  assert.equal(plan(toPerson(page({ Status: { type: "select", select: { name: "Vacant" } } })), []).action, "skip");
  assert.equal(plan(toPerson(page({ Email: { type: "email", email: null } })), []).reason, "No usable email in Notion");
  const blank = plan(toPerson(page({ Role: { type: "rich_text", rich_text: [] } })), [known()]);
  assert.ok(!blank.changes.some((c) => c.field === "title"), "a blank cell erases nothing");
});

test("Notion pages are read to the end, and other databases are refused", async () => {
  const asked: unknown[] = [];
  const two = (async (_u: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    asked.push(body.start_cursor);
    return Response.json(body.start_cursor ? { results: [page()], has_more: false, next_cursor: null } : { results: [page(), page()], has_more: true, next_cursor: "n" });
  }) as typeof fetch;
  assert.equal((await listTeam(env, two)).length, 3);
  assert.deepEqual(asked, [undefined, "n"]);
  const other = (async () => Response.json({ ...page(), parent: { data_source_id: "b".repeat(32) } })) as typeof fetch;
  await assert.rejects(getPage(env, "a".repeat(32), other), /isn't in the team database/);
  await assert.rejects(getPage(env, "../users", other), /isn't a Notion page/);
  await assert.rejects(listTeam(env, (async () => new Response("", { status: 401 })) as typeof fetch), /didn't accept the saved key/);
});

test("only files stored in Notion are downloaded", async () => {
  const at = (url: string) => page({ Headshot: { type: "files", files: [{ name: "x", type: "external", external: { url } }] } });
  const ok = (async () => new Response("x")) as typeof fetch;
  await fetchNotionFile(env, page(), "photo", ok);
  for (const url of ["http://127.0.0.1:8788/x", "https://evil.example/x", "https://evilamazonaws.com/x", "http://s3.amazonaws.com/x"]) await assert.rejects(fetchNotionFile(env, at(url), "photo", ok), /another website/, url);
});

test("people can't change their own official details; bad values are refused", () => {
  assert.throws(() => readProfile({ graduation: "Spring 2030" }, { admin: false }), /Only portal admins/);
  assert.deepEqual(readProfile({ hobbies: " chess ", shirt: "", extra: 1 }, { admin: false }), { hobbies: "chess", shirt: null });
  assert.deepEqual(readProfile({ dob: "1999-02-03" }, { admin: true }), {}, "birthdays are not collected");
  for (const bad of [{ phone: "call me" }, { level: "BS" }, { shirt: "huge" }]) assert.throws(() => readProfile(bad, { admin: true }), JSON.stringify(bad));
});

test("files are recognized by their contents", () => {
  const b = (s: string) => new TextEncoder().encode(s);
  assert.equal(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), "image/png");
  assert.equal(sniff(b("%PDF-1.7")), "application/pdf");
  assert.equal(sniff(b("<svg onload=alert(1)>")), null);
});
