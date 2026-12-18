/** iCalendar (RFC 5545) helpers shared by "Add to calendar" and the /events.ics feed. */

/** Escapes TEXT values: backslash, semicolon, comma and newlines. */
export const escapeText = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** A UTC timestamp like 20270115T230000Z. */
export const toUtc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Folds a content line at 75 octets, never splitting a UTF-8 character. */
export function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length ? 74 : 75; // continuation lines start with a space
    if (bytes + n > limit) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export type IcsEvent = {
  uid: string;
  start: number;
  end?: number | null;
  title: string;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  status?: "CONFIRMED" | "TENTATIVE" | "CANCELLED";
  stamp?: number;
};

/** One VEVENT block, unfolded lines (call fold on each). Events without a valid end last one hour. */
export function veventLines(e: IcsEvent): string[] {
  const end = e.end && e.end > e.start ? e.end : e.start + 60 * 60 * 1000;
  return [
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${toUtc(e.stamp ?? Date.now())}`,
    `DTSTART:${toUtc(e.start)}`,
    `DTEND:${toUtc(end)}`,
    `SUMMARY:${escapeText(e.title)}`,
    e.location ? `LOCATION:${escapeText(e.location)}` : "",
    e.description ? `DESCRIPTION:${escapeText(e.description)}` : "",
    e.url ? `URL:${e.url}` : "",
    e.status ? `STATUS:${e.status}` : "",
    "END:VEVENT",
  ].filter(Boolean);
}

export function calendar(events: IcsEvent[], name?: string): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Drexel GSA//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(name ? [`X-WR-CALNAME:${escapeText(name)}`, "X-WR-TIMEZONE:America/New_York", "REFRESH-INTERVAL;VALUE=DURATION:PT6H"] : []),
    ...events.flatMap(veventLines),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

