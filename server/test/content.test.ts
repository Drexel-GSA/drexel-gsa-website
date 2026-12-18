import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldsFor, fromMarkdown, requiredProblems, sectionOf, toForm, toMarkdown, toStored, TYPES, typeById } from "../content-types.ts";

const T = (id: string) => typeById(id);
const f = (id: string, name: string) => T(id).fields.find((x) => x.name === name)!;

test("every Studio section is covered, with unique ids", () => {
  const ids = TYPES.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["event", "newsletter", "announcement", "recap", "aboutPage", "getInvolvedPage", "boardTerm", "resource", "organization", "governingDocument", "siteSettings"]) assert.ok(ids.includes(id), id);
});

test("sections are matched by id and kind, so a resource editor can't touch settings", () => {
  assert.equal(sectionOf({ _id: "siteSettings", _type: "siteSettings" })?.id, "siteSettings");
  assert.equal(sectionOf({ _id: "drafts.aboutPage", _type: "page" })?.id, "aboutPage");
  assert.equal(sectionOf({ _id: "x1", _type: "post", kind: "recap" })?.id, "recap");
  assert.equal(sectionOf({ _id: "x1", _type: "page" }), null);
  assert.throws(() => typeById("user"));
});

test("only listed fields are written, and the section's fixed values are forced", () => {
  const v = fieldsFor(T("announcement"), { title: "Hi", kind: "newsletter", _id: "evil", secret: 1 });
  assert.deepEqual(Object.keys(v).sort(), ["kind", "title"]);
  assert.equal(v.kind, "announcement");
});

test("values are checked by kind", () => {
  assert.throws(() => toStored(f("resource", "url"), "http://x.example"), /https/);
  assert.throws(() => toStored(f("siteSettings", "email"), "nope"), /email/);
  assert.throws(() => toStored(f("newsletter", "issueMonth"), "2027-13"), /month/);
  assert.throws(() => toStored(f("resource", "category"), "Parties"), /one of/);
  assert.throws(() => toStored(f("event", "gallery"), [{ assetId: "image-a-1x1-jpg", alt: "no" }]), /description/);
  assert.throws(() => toStored(f("governingDocument", "pdf"), { assetId: "image-a-1x1-jpg" }), /PDF/);
  assert.throws(() => toStored(f("siteSettings", "socialLinks"), [{ label: "Instagram", url: "javascript:alert(1)" }]), /https/);
  const g = toStored(f("event", "gallery"), [{ assetId: "image-a-10x10-jpg", alt: "Students at the pop-up" }]) as { _key: string; alt: string }[];
  assert.equal(g[0].alt, "Students at the pop-up");
  assert.ok(g[0]._key);
});

test("a false checkbox inside a group is kept (E-Board applications closed)", () => {
  const v = toStored(f("siteSettings", "eboardApplication"), { open: false, url: "" }) as Record<string, unknown>;
  assert.deepEqual(v, { open: false });
});

test("references stay plain ids, and lists keep their keys", () => {
  assert.deepEqual(toStored(f("siteSettings", "currentBoardTerm"), "term2026"), { _type: "reference", _ref: "term2026" });
  assert.throws(() => toStored(f("siteSettings", "currentBoardTerm"), "a b"));
  const m = toStored(f("boardTerm", "members"), [{ _key: "portal-3", name: "A", role: "Chair" }]) as { _key: string; _type: string }[];
  assert.deepEqual([m[0]._key, m[0]._type], ["portal-3", "boardMember"]);
});

test("formatted text round-trips through Markdown, and links must be https", () => {
  const md = "## Article I\n\nThe name is **GSA**, see [the site](https://drexel.edu/).\n\n- one\n- two\n\n*Italic* end";
  const blocks = fromMarkdown(f("aboutPage", "body"), md)!;
  assert.equal(blocks[0].style, "h2");
  assert.equal(blocks[2].listItem, "bullet");
  assert.equal(toMarkdown(blocks), md);
  assert.throws(() => fromMarkdown(f("aboutPage", "body"), "[x](javascript:alert(1))"), /https/);
});

test("what blocks publishing: required fields, including inside lists", () => {
  const p = requiredProblems(T("boardTerm"), { academicYear: "2026–27", members: [{ name: "A" }] });
  assert.deepEqual(p, ['Board members #1: fill in "Position".']);
  assert.ok(requiredProblems(T("newsletter"), { title: "T" }).some((x) => /Issue month/.test(x)));
});

test("stored values come back as form values", () => {
  assert.deepEqual(toForm(f("event", "image"), { asset: { _ref: "image-a-1x1-jpg" }, alt: "Photo here" }), { assetId: "image-a-1x1-jpg", alt: "Photo here", credit: "" });
  assert.equal(toForm(f("siteSettings", "currentBoardTerm"), { _ref: "t1" }), "t1");
  assert.deepEqual(toForm(f("newsletter", "relatedEvents"), [{ _ref: "e1" }]), ["e1"]);
});
