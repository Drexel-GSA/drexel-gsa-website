import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { ASKS, draft, rosterRows, suggest, type Advisor, type AskPerson } from "../../web/components/portal/ask-rules.ts";
import { workbook } from "../../web/components/portal/xlsx.ts";

const person = (id: number, name: string, extra: Partial<AskPerson> = {}): AskPerson => ({
  id, name, email: `${name.toLowerCase()}@drexel.edu`, title: "Chair", department: "Student Life", college: null, level: "PhD", graduation: "Spring 2028", active: 1, office: null, systems: [], ...extra,
});
const ask = (id: string) => ASKS.find((a) => a.id === id)!;
const people = [
  person(1, "Avery"),
  person(2, "Blake", { office: { space: "GSA Office", status: "requested", reason: "Holds office hours" } }),
  person(3, "Casey", { active: 0, office: { space: "GSA Office", status: "active", reason: null } }),
  person(4, "Drew", { active: 0 }),
];

test("the people a request is about come first; former members only when access is taken back", () => {
  const office = rosterRows(ask("office"), people);
  assert.equal(office.flagged, 1);
  assert.deepEqual(office.rows.map((r) => r[1]), ["Blake", "Avery"]);
  assert.equal(office.rows[0][0], "Needs access to GSA Office (Holds office hours)");

  const remove = rosterRows(ask("office-remove"), people);
  assert.deepEqual(remove.rows.map((r) => r[1]), ["Casey", "Avery", "Blake"]);
  assert.equal(remove.rows[0][9], "Left the board");

  const dl = rosterRows(ask("dragonlink"), [...people.slice(0, 2), person(5, "Emery", { systems: ["DragonLink"] })]);
  assert.deepEqual(dl.rows.map((r) => [r[1], r[0]]), [["Avery", "Add as an officer"], ["Blake", "Add as an officer"], ["Emery", ""]]);
});

test("advisors who handle the topic are suggested first, and former advisors are left out", () => {
  const a = (id: number, name: string, handles: string | null, active = 1): Advisor => ({ id, name, handles, active, title: null, office: null, email: null, phone: null, notes: null });
  const list = suggest(ask("office"), [a(1, "Aa", "events"), a(2, "Zz", "Office keys, rooms"), a(3, "Mm", "office", 0)]);
  assert.deepEqual(list.map((x) => x.name), ["Zz", "Aa"]);
});

test("the email lists who needs what and signs off with the sender's position", () => {
  const d = draft(ask("office"), people, { name: " Dr. Smith " }, { name: "Sam Rivera", title: "President" });
  assert.equal(d.count, 1);
  assert.match(d.body, /^Dear Dr\. Smith,\n/);
  assert.match(d.body, /- Blake, Chair \(blake@drexel\.edu\): Needs access to GSA Office/);
  assert.match(d.body, /President, Graduate Student Association, Drexel University$/);
  assert.match(draft(ask("office"), [people[0]], null, { name: "X", title: null }).body, /^Hello,[\s\S]*No one is waiting/);
});

test("the spreadsheet is a valid zip with the header, rows and highlighted first rows", () => {
  const { rows, flagged } = rosterRows(ask("office"), people);
  const file = workbook("Office access", ["Request", "Name"], [...rows.map((r) => r.slice(0, 2)), ["=1+1", "Zoë & <co>"]], { highlight: (i) => i < flagged });
  assert.deepEqual([...file.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  const text = new TextDecoder().decode(file);
  assert.match(text, /\[Content_Types\]\.xml/);
  assert.match(text, /Zoë &amp; &lt;co&gt;/);
  assert.doesNotMatch(text, /<f>/);
  if (process.env.XLSX_OUT) writeFileSync(process.env.XLSX_OUT, file);
});
