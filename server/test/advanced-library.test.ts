import assert from "node:assert/strict";
import { test } from "node:test";
import { fromBlocks, fromPage, safeLink, toBlocks, toProps, type Block, type DocPage } from "../advanced/notion-docs.ts";
import { categoryFromLabel, citation, docHash, follows, mentionedRefs, parseSections, personalLink, readHash, searchSections, slugify, withAnchors } from "../../web/components/portal-advanced/library-rules.ts";

// Shaped like text copied out of a PDF: a contents list with dot leaders and page numbers, wrapped lines,
// bullets on their own line, page numbers, and a numbered list inside a section that must not become headings.
const SAMPLE = `SAMPLE ASSOCIATION
BYLAWS

CONTENTS
1. STRUCTURE ------------------------------------------ 3
1.1 Officers ------------------------------------------ 3
2. MONEY ---------------------------------------------- 4
2.1 Budgets ------------------------------------------- 4
2.1.1 Small grants ------------------------- Error! Bookmark not defined.

1. STRUCTURE
The association shall consist of officers and
members.

1.1 Officers
•

Chair the meetings.

•

Keep the records.
o Minutes (can be delegated)

3

To report a problem:
1. Fill in the online form
2. Call the office
2. MONEY
Money rules.
2.1 Budgets
Each team gets a budget.
2.1.1 Small grants
Up to $500.
`;

test("a document splits into its numbered sections, skipping the contents list, page numbers and numbered lists", () => {
  const s = parseSections(SAMPLE);
  assert.deepEqual(s.map((x) => [x.ref, x.title, x.depth]), [
    ["1", "STRUCTURE", 1],
    ["1.1", "Officers", 2],
    ["2", "MONEY", 1],
    ["2.1", "Budgets", 2],
    ["2.1.1", "Small grants", 3],
  ]);
  assert.equal(s[0].body, "The association shall consist of officers and members.");
  assert.equal(s[1].body, "• Chair the meetings.\n\n• Keep the records.\n\n◦ Minutes (can be delegated)\n\nTo report a problem:\n\n1. Fill in the online form\n\n2. Call the office");
});

test("text without numbered headings is kept whole, so it can still be searched", () => {
  const s = parseSections("Welcome.\n\nThis guide has no numbers.");
  assert.equal(s.length, 1);
  assert.equal(s[0].title, "Full text");
  assert.match(s[0].body, /no numbers/);
  assert.deepEqual(parseSections("   "), []);
});

test("an outline number follows the one before it: a first child, a next sibling, or back up a level", () => {
  assert.ok(follows(null, "1"));
  assert.ok(!follows(null, "3"));
  assert.ok(follows("3", "3.1"));
  assert.ok(!follows("3", "3.2"));
  assert.ok(follows("3.3.1", "3.4"));
  assert.ok(follows("5.5.3", "5.5.5"));
  assert.ok(!follows("2.4", "1"));
  assert.ok(!follows("2.4", "2"));
  assert.ok(!follows("3.1", "3.1.1.1"));
});

test("links and citations point to one section and survive a round trip", () => {
  assert.equal(docHash("gsa-bylaws", "3.3.1"), "#library/gsa-bylaws/3.3.1");
  assert.deepEqual(readHash("#library/gsa-bylaws/3.3.1"), { slug: "gsa-bylaws", anchor: "3.3.1" });
  assert.deepEqual(readHash("#library"), { slug: null, anchor: null });
  assert.deepEqual(readHash("#library/BAD SLUG/1"), { slug: null, anchor: null });
  assert.deepEqual(readHash("#team"), { slug: null, anchor: null });
  assert.equal(slugify("GSA Bylaws & Constitution 2026–2027"), "gsa-bylaws-constitution-2026-2027");
  assert.equal(slugify("!!!"), "document");
  assert.equal(citation({ title: "Bylaws", edition: "2026–2027" }, { ref: "3.1", title: "President" }), "Bylaws (2026–2027), §3.1 President");
  assert.deepEqual(mentionedRefs("See §3.1, § 7.2 and §3.1 again"), ["3.1", "7.2"]);
});

test("unnumbered sections get a name to link to, never the same one twice", () => {
  const a = withAnchors([
    { ref: "", title: "Purpose", depth: 1, body: "" },
    { ref: "", title: "Purpose", depth: 1, body: "" },
    { ref: "1", title: "One", depth: 1, body: "" },
  ]);
  assert.deepEqual(a.map((x) => x.anchor), ["purpose", "purpose-2", "1"]);
});

test("search finds sections by title first, with a piece of the matching text", () => {
  const s = parseSections(SAMPLE);
  const hits = searchSections(s, "budget");
  assert.equal(hits[0].ref, "2.1");
  assert.deepEqual(searchSections(s, "minutes records").map((h) => h.ref), ["1.1"]);
  assert.deepEqual(searchSections(s, ""), []);
});

/** What Notion sends back for blocks the portal wrote. */
function echo(blocks: unknown[]): (Block & { children?: Block[] })[] {
  return (blocks as { type: string; [k: string]: unknown }[]).map((b, i) => {
    const inner = b[b.type] as { rich_text: { text: { content: string } }[]; children?: unknown[] };
    const rich_text = inner.rich_text.map((r) => ({ plain_text: r.text.content }));
    return { id: `b${i}`, type: b.type, has_children: Boolean(inner.children), [b.type]: { rich_text }, ...(inner.children ? { children: echo(inner.children) } : {}) };
  });
}

test("sections go to Notion as headings and text, and read back the same", () => {
  const s = parseSections(SAMPLE);
  const blocks = toBlocks(s) as { type: string }[];
  assert.deepEqual(blocks.filter((b) => b.type.startsWith("heading")).map((b) => b.type), ["heading_1", "heading_2", "heading_1", "heading_2", "heading_3"]);
  assert.deepEqual(fromBlocks(echo(blocks)), s);
});

test("a page written by hand in Notion still reads as sections", () => {
  const t = (type: string, text: string, extra = {}) => ({ id: text, type, [type]: { rich_text: [{ plain_text: text }], ...extra } });
  const s = fromBlocks([
    t("paragraph", "Read this first."),
    t("heading_2", "Purpose"),
    t("numbered_list_item", "Meet monthly"),
    t("numbered_list_item", "Keep minutes"),
    t("to_do", "Agree the budget", { checked: true }),
    t("heading_1", "4.2 Official Selection:"),
    { ...t("bulleted_list_item", "Interviews"), children: [t("bulleted_list_item", "By the President")] },
    { id: "d", type: "divider", divider: {} },
  ]);
  assert.deepEqual(s.map((x) => [x.ref, x.title, x.depth, x.body]), [
    ["", "Introduction", 1, "Read this first."],
    ["", "Purpose", 2, "1. Meet monthly\n\n2. Keep minutes\n\n☑ Agree the budget"],
    ["4.2", "Official Selection", 2, "• Interviews\n\n◦ By the President"],
  ]);
});

test("Notion's columns map to the portal's details and back", () => {
  const props = toProps({ title: "Bylaws", category: "governing", edition: "2026–2027", summary: null });
  assert.deepEqual(props.Type, { select: { name: "Constitution and bylaws" } });
  assert.deepEqual(props.Summary, { rich_text: [] });
  const page: DocPage = {
    id: "p",
    last_edited_time: "x",
    url: "https://www.notion.so/p",
    properties: {
      Name: { type: "title", title: [{ plain_text: "Bylaws" }] },
      Type: { type: "select", select: { name: "Constitution and bylaws" } },
      Edition: { type: "rich_text", rich_text: [{ plain_text: "2026–2027" }] },
      Summary: { type: "rich_text", rich_text: [] },
      File: { type: "files", files: [{ name: "bylaws.pdf", type: "file", file: { url: "https://x.amazonaws.com/f" } }] },
      Link: { type: "url", url: "https://drexel0.sharepoint.com/sites/gsa/bylaws" },
    },
  };
  assert.deepEqual(fromPage(page), { title: "Bylaws", category: "governing", edition: "2026–2027", summary: null, file_name: "bylaws.pdf", link: "https://drexel0.sharepoint.com/sites/gsa/bylaws", notion_url: "https://www.notion.so/p" });
  assert.deepEqual(toProps({ link: null }).Link, { url: null });
  assert.equal(categoryFromLabel("meeting RECORDS"), "records");
  assert.equal(categoryFromLabel("Spec"), "other");
  assert.equal(categoryFromLabel(null), "other");
});

test("only web links are kept, and personal OneDrive links are spotted", () => {
  assert.equal(safeLink(" https://dragonlink.drexel.edu/organization/x "), "https://dragonlink.drexel.edu/organization/x");
  assert.equal(safeLink("javascript:alert(1)"), null);
  assert.equal(safeLink("http://insecure.example"), null);
  assert.equal(safeLink(null), null);
  assert.ok(personalLink("https://drexel0-my.sharepoint.com/:w:/g/personal/abc123_drexel_edu/xyz"));
  assert.ok(!personalLink("https://drexel0.sharepoint.com/sites/GSA/Shared%20Documents/x"));
  assert.ok(!personalLink(null));
});

test("a table in a Notion page reads as one line per row", () => {
  const cell = (s: string) => [{ plain_text: s }];
  const s = fromBlocks([
    { id: "h", type: "heading_1", heading_1: { rich_text: [{ plain_text: "Timeline" }] } },
    { id: "t", type: "table", table: {}, has_children: true, children: [
      { id: "r1", type: "table_row", table_row: { cells: [cell("When"), cell("Task"), cell("Owner")] } },
      { id: "r2", type: "table_row", table_row: { cells: [cell("8 weeks"), cell("Submit the event form"), cell("")] } },
    ] },
  ]);
  assert.equal(s[0].body, "• When · Task · Owner\n\n• 8 weeks · Submit the event form");
});
