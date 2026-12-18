import assert from "node:assert/strict";
import { test } from "node:test";
import { calendar, escapeText, fold } from "../../web/lib/ics.ts";

test("escapes iCalendar text (including semicolons)", () => {
  assert.equal(escapeText("Lounge; Room 010A, Main\\Bldg\nBring ID"), "Lounge\\; Room 010A\\, Main\\\\Bldg\\nBring ID");
});

test("folds long lines at 75 octets without splitting characters", () => {
  const line = `DESCRIPTION:${"é".repeat(60)}`;
  const parts = fold(line).split("\r\n");
  const enc = new TextEncoder();
  assert.ok(parts.length > 1);
  assert.ok(enc.encode(parts[0]).length <= 75);
  for (const p of parts.slice(1)) {
    assert.ok(p.startsWith(" "));
    assert.ok(enc.encode(p).length <= 75);
  }
  assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(""), line);
});

test("builds a calendar with status, default end and CRLF line endings", () => {
  const start = Date.UTC(2027, 0, 15, 23, 0);
  const ics = calendar([{ uid: "mixer@drexel-gsa", start, title: "Research mixer", status: "TENTATIVE", stamp: start }], "Drexel GSA events");
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART:20270115T230000Z\r\nDTEND:20270116T000000Z/);
  assert.match(ics, /STATUS:TENTATIVE/);
  assert.match(ics, /X-WR-CALNAME:Drexel GSA events/);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics));
});

