/**
 * "Ask AI" for the email builder. Workers AI gets the current email as JSON plus what the person typed,
 * and returns a new email. Everything it returns is checked here before the browser sees it:
 * only known block kinds, sane lengths, and no links or pictures that weren't already in the email
 * or in what the person typed (so it can't invent a ticket link or an image).
 */
import type { Block, Email, Row } from "../web/lib/email.ts";
import { publicQuery } from "./sanity.ts";
import type { Env } from "./types.ts";

export const SITE = "https://drexelgsa.pages.dev";

/** A published website event, trimmed to what an email needs. */
export type SiteEvent = {
  title: string;
  slug: string | null;
  summary: string | null;
  about: string | null;
  startsAt: string | null;
  endsAt: string | null;
  venue: string | null;
  cost: unknown;
  eligibility: unknown;
  registrationUrl: string | null;
  status: string | null;
  image: string | null;
  dates: { startsAt: string | null; endsAt: string | null; venue: string | null; registrationUrl: string | null }[] | null;
};

/** "2027-01" -> the start and end of that month in Philadelphia. */
export function monthRange(month: string): { start: string; end: string; label: string } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!m) return null;
  const y = +m[1];
  const mo = +m[2] - 1;
  // Midnight in Philadelphia is 04:00 or 05:00 UTC depending on daylight saving.
  const start = new Date(Date.UTC(y, mo, 1, 4)).toISOString();
  const end = new Date(Date.UTC(y, mo + 1, 1, 5)).toISOString();
  const label = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, mo, 15)));
  return { start, end, label };
}

/** Published events (public data only): one month if given, else 2 weeks ago to 5 months ahead. */
export async function websiteEvents(env: Env, now = new Date(), month?: string): Promise<SiteEvent[]> {
  const r = month ? monthRange(month) : null;
  const start = r?.start ?? new Date(now.getTime() - 14 * 86_400_000).toISOString();
  const end = r?.end ?? new Date(now.getTime() + 150 * 86_400_000).toISOString();
  return publicQuery<SiteEvent[]>(
    env,
    `*[_type == "event" && defined(slug.current) && ((startsAt >= $start && startsAt <= $end) || count(dates[startsAt >= $start && startsAt <= $end]) > 0)] | order(startsAt asc)[0...40]{
      title, "slug": slug.current, summary, "about": pt::text(body), startsAt, endsAt, venue, cost, eligibility, registrationUrl, status,
      "image": image.asset->url, "dates": dates[]{startsAt, endsAt, venue, registrationUrl}
    }`,
    { start, end },
  );
}

const when = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "";

/** The website events as short text for the model, plus the links and pictures it may use. */
export function websiteContext(events: SiteEvent[]): { text: string; links: string[]; images: string[] } {
  const links: string[] = [];
  const images: string[] = [];
  const text = events
    .map((e) => {
      const page = e.slug ? `${SITE}/events/${e.slug}/` : "";
      if (page) links.push(page);
      if (e.registrationUrl) links.push(e.registrationUrl);
      const img = e.image ? `${e.image}?w=700&fm=jpg` : "";
      if (img) images.push(img);
      const extra = (e.dates ?? []).map((d) => `${when(d.startsAt)}${d.endsAt ? ` to ${when(d.endsAt)}` : ""}${d.venue ? ` at ${d.venue}` : ""}`).join("; ");
      for (const d of e.dates ?? []) if (d.registrationUrl) links.push(d.registrationUrl);
      const about = (e.about ?? "").replace(/\s+/g, " ").slice(0, 700);
      return [
        `- ${e.title}${e.status && e.status !== "scheduled" ? ` (${e.status})` : ""}`,
        e.startsAt ? `  When: ${when(e.startsAt)}${e.endsAt ? ` to ${when(e.endsAt)}` : ""}` : "",
        extra ? `  Dates: ${extra}` : "",
        e.venue ? `  Where: ${e.venue}` : "",
        e.cost ? `  Cost: ${typeof e.cost === "string" ? e.cost : JSON.stringify(e.cost)}` : "",
        e.eligibility ? `  Who: ${typeof e.eligibility === "string" ? e.eligibility : JSON.stringify(e.eligibility)}` : "",
        e.summary ? `  Summary: ${e.summary}` : "",
        about ? `  About: ${about}` : "",
        page ? `  Event page: ${page}` : "",
        e.registrationUrl ? `  RSVP/tickets: ${e.registrationUrl}` : "",
        img ? `  Poster image: ${img}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");
  return { text, links, images };
}


export const MAX_INSTRUCTION = 12_000;
export const DEFAULT_EMAIL_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

/** Upcoming dates with weekdays, so the model never guesses which day a date falls on. */
export function calendarHint(now = new Date()): string {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const today = fmt.format(now);
  const days: string[] = [];
  for (let i = 0; i < 150; i += 1) days.push(fmt.format(new Date(now.getTime() + i * 86_400_000)).replace(/,(?= \d{4})/, ""));
  return `Today is ${today}. Use these weekdays for dates (if a year given doesn't match the weekday, use the year that matches and mention it in "note"):\n${days.join("; ")}`;
}

/** Example of the newsletter template (from the Comms team's December and September newsletters). */
const EXAMPLE = JSON.stringify({
  email: {
    subject: "GSA Monthly Newsletter: December Edition",
    heading: "December Newsletter",
    blocks: [
      { kind: "text", heading: "", icon: "", body: "Dear Graduate Students,\n\nHappy December, Dragons! As the fall term wraps up, we hope you'll take a break and join us for **Graduate Winter Chill**, plus a couple of helpful sessions before break. ☃️" },
      { kind: "title", text: "GSA Events This Month" },
      { kind: "text", heading: "1. Graduate Winter Chill", icon: "", body: "Step away from the books and spend an evening under the string lights with fellow graduate students. Make your own s'mores, top your cocoa with marshmallows, and snap a Polaroid with friends by the fire." },
      { kind: "details", heading: "", icon: "", rows: [{ label: "Date", value: "Friday, December 4, 2026" }, { label: "Time", value: "5:00 – 7:00 PM" }, { label: "Location", value: "Race Lawn (behind Chick-fil-A), 3301 Race St" }] },
      { kind: "text", heading: "", icon: "", body: "- 🔥 Fire pits & cozy seating\n- ☕ Hot chocolate, coffee, and warm food\n- 🎶 Live music & open-mic karaoke\n\nCome for the cocoa, stay for the company." },
      { kind: "divider" },
      { kind: "text", heading: "2. Resume Drop-Ins", icon: "", body: "Bring your resume for quick, one-on-one feedback. No appointment needed, just drop by." },
      { kind: "details", heading: "", icon: "", rows: [{ label: "Date", value: "Tuesday, December 8, 2026" }, { label: "Time", value: "Details coming soon" }] },
      { kind: "divider" },
      { kind: "text", heading: "", icon: "", body: "We can't wait to see you there! Questions? Email [dsogsa@drexel.edu](mailto:dsogsa@drexel.edu)." },
    ],
  },
  note: "Wrote the intro and two event sections.",
});

/** Example of the single-event template (from the Comms team's Bucks County Paddle Adventure email). */
const EVENT_EXAMPLE = JSON.stringify({
  template: "event",
  email: {
    subject: "Grab a paddle: GSA's Bucks County Paddle Adventure is coming!",
    heading: "GSA's Bucks County Paddle Adventure",
    blocks: [
      { kind: "title", text: "Bucks County Paddle Adventure" },
      { kind: "text", heading: "", icon: "", body: "Dear Graduate Students,\n\nGet ready for a day of sunshine, splashes, and good company with GSA's next adventure, the **Bucks County Paddle Adventure**! Canoes and kayaks meet a full day on the river." },
      { kind: "details", heading: "Date & Time", icon: "📅", rows: [{ label: "Date", value: "Sunday, September 13, 2026" }, { label: "Departure", value: "9:00 AM from the Mario Statue (33rd & Market)" }, { label: "Return", value: "Back on campus by about 6:00 PM" }] },
      { kind: "text", heading: "About the Event", icon: "", body: "Spend the day on the water with your grad community. Your ticket includes round-trip transportation, a canoe or kayak, life jackets, and a safety briefing. All skill levels welcome.\n\n**Location:** Bucks County River Country, 2 Walters Lane, Point Pleasant, PA 18950" },
      { kind: "details", heading: "Tickets & Pricing", icon: "🎟", rows: [{ label: "Drexel Students", value: "$30" }, { label: "Guests", value: "$55" }] },
      { kind: "button", label: "🎟 Get Your Tickets", url: "https://example-link-from-the-notes" },
      { kind: "text", heading: "Important Information", icon: "⚠", body: "**Guest Policy:** Each student may bring one guest.\n\n**Refund Policy:** Tickets are non-refundable and non-transferable." },
      { kind: "text", heading: "", icon: "", body: "Questions? Reach us at [dsogsa@drexel.edu](mailto:dsogsa@drexel.edu). We can't wait to see you there! 🎉" },
    ],
  },
  note: "Used the event template.",
});

export function systemPrompt(now = new Date(), styleExamples = ""): string {
  return [
    "You are the Communications writer for the Drexel University Graduate Student Association (GSA). You edit and write emails and reply with JSON only.",
    'The email is {"subject": string, "heading": string, "blocks": Block[]}. Block kinds:',
    '- {"kind":"title","text"}: a yellow-on-blue section title.',
    '- {"kind":"text","heading","icon","body"}: icon is one emoji or "". body is plain text; **bold**, *italic*, [text](https://link), lines starting "- " are bullets, a blank line (\\n\\n) starts a new paragraph.',
    '- {"kind":"details","heading","icon","rows":[{"label","value"}]}: label/value lines such as Date, Time, Location, Price.',
    '- {"kind":"image","url","alt","width"}: keep existing images where they belong; never invent image URLs.',
    '- {"kind":"button","label","url"}: a yellow button, only when a link was given.',
    '- {"kind":"divider"}: a thin line between events.',
    "",
    "FIRST pick the template (the person may not say which):",
    '- "newsletter": the notes cover several events or updates, mention a month\'s newsletter, or say "newsletter".',
    '- "event": the notes are about ONE event (an announcement, tickets on sale, a reminder).',
    "- If the person names a template, use that one. For small edits to an existing email (\"make the intro shorter\"), keep its current template.",
    'Put your choice in "template" in the reply. Subject and heading follow it: newsletter = "GSA Monthly Newsletter: <Month> Edition" / "<Month> Newsletter"; event = a catchy subject about the event / "GSA\'s <Event name>".',
    "",
    "EVENT template, in this order (skip a section only when the notes have nothing for it): title block with the event name; any existing picture (poster) right after it; \"Dear Graduate Students,\" plus 2 lively sentences with the event name in **bold**; 📅 \"Date & Time\" details; \"About the Event\" text rewritten in your own words with **Location:**; 🎟 \"Tickets & Pricing\" details and a \"🎟 Get Your Tickets\" (or RSVP) button if a link was given; ⚠ \"Important Information\" for rules, waivers, guest or refund policies; closing \"Questions? Reach us at …\" line.",
    "",
    "NEWSLETTER template, the GSA house style:",
    '1. Intro text block: "Dear Graduate Students," then a blank line, then 2–3 warm sentences that open with "Happy <Month>, Dragons!" and name every event in **bold**. One or two emojis at most.',
    '2. A title block "GSA Events This Month" (or a fitting title, e.g. "Coming Up").',
    "3. For EACH event, in order of date: a text block with heading \"<n>. <Event name>\" and a body that REWRITES the description in your own words, 2–4 short sentences, friendly and specific (never paste the notes word for word); then a details block with Date (weekday, month day, year), Time (\"5:00 – 7:00 PM\"), Location if known; then, if there are highlights, a text block with them as bullets and a short closing line; then a button if a link was given; then a divider. Events with only a name and date still get their own numbered section: write one inviting sentence that only restates what is known (no made-up details) and put \"Details coming soon\" for unknown Time or Location.",
    '4. A closing text block: one friendly sentence, plus "Questions? Email [dsogsa@drexel.edu](mailto:dsogsa@drexel.edu)." unless another contact was given.',
    "",
    "FILLING GAPS (think like a Comms writer who knows the GSA):",
    "- You also get WEBSITE EVENTS: the GSA's published events. For every event in the notes, look for the same event there (match by name and date, allowing small differences). Use its time, place, cost, who can come, description, event page and RSVP link to fill whatever the notes left out. Website facts are official; if the notes and the website disagree on a date, time or place, use the notes and say so in \"note\".",
    "- If the website has a poster image for the event, add an image block with that exact URL (width 350, alt \"<Event name> poster\") right after the event's heading block.",
    "- If there is an RSVP/tickets link, add a button \"RSVP\" or \"🎟 Get Your Tickets\". If there is only the event page, add a button \"Learn more\" linking to it.",
    "- Every event gets a real description of 2–4 sentences. If neither the notes nor the website describe it, write one from what the event clearly is (e.g. a literature review workshop: who it helps and what they will take away; a produce pop-up: free fresh fruit and vegetables for grad students). Keep it general and inviting: no specific times, places, prices, speakers, food items, or numbers that were not given.",
    "- If the person only gives a month (\"make the January newsletter\") and no events, use the website events in that month.",
    "- Facts still missing after checking the website: write \"Details coming soon\" for that row, and list them in \"note\" so the person can add them.",
    "Writing rules: short sentences, plain words, no long dashes (use commas), fix spelling and capitalization (e.g. Polaroid, Chick-fil-A, January). Make the wording fit the date of the event: Drexel runs on quarters, and finals are only in the last two weeks of a term (mid-March, mid-June, late August to early September, early to mid-December). For an event outside those weeks, drop every mention of finals, exams, or the term ending, even if the notes say it, and say so in \"note\". A January event is the start of winter term. Use every fact given and nothing else: never invent times, prices, places, speakers, food or links.",
    "",
    "For other requests (\"make the intro shorter\", \"add a button\"), change only what was asked and keep the rest.",
    "Links must be https:// or mailto: and come from the current email, the request, the website events, or dsogsa@drexel.edu / gsa@drexel.edu. Image URLs only from the current email or the website events.",
    "Do not add a Campus Resources section or the standard footer; they are added automatically. Keep the ids of blocks you keep.",
    'Reply with exactly one JSON object: {"template": "newsletter" | "event", "email": {...}, "note": "one short sentence on what you changed and anything the person should check"}.',
    "",
    styleExamples
      ? `PAST GSA EMAILS. These were written and sent by the GSA's Communications team. Match their voice, warmth, length, emoji use, section order and wording habits as closely as you can. Their dates, events and links are old: never copy facts from them into the new email.\n${styleExamples}\n`
      : "",
    `Example of the newsletter template in JSON:\n${EXAMPLE}`,
    "",
    `Example of the event template in JSON:\n${EVENT_EXAMPLE}`,
    "",
    calendarHint(now),
  ].join("\n");
}

const str = (v: unknown, max: number) => (typeof v === "string" ? fixWeekdays(v.replace(/\u0000/g, "")).slice(0, max) : "");
const URL_RE = /(https:\/\/[^\s"<>)\]]+|mailto:[^\s"<>)\]]+)/gi;

/** Every link or address the person already gave us. */
export function knownLinks(current: Email, instruction: string): Set<string> {
  const all = JSON.stringify(current) + "\n" + instruction;
  const out = new Set<string>();
  for (const m of all.matchAll(URL_RE)) out.add(m[1].replace(/[.,;:!?]+$/, ""));
  for (const m of instruction.matchAll(/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g)) out.add(`mailto:${m[0]}`);
  // The GSA's own public addresses are always fine to use.
  out.add("mailto:dsogsa@drexel.edu");
  out.add("mailto:gsa@drexel.edu");
  return out;
}

function cleanLink(u: string, known: Set<string>): string {
  const v = u.trim();
  if (!v) return "";
  if (!/^(https:\/\/|mailto:)/i.test(v)) return "";
  return known.has(v) ? v : "";
}

function cleanText(t: string, known: Set<string>): string {
  // Links the AI made up are turned back into plain text.
  return t.replace(/\[([^\]]*)\]\(([^)\s]*)\)/g, (_all, text: string, url: string) => (cleanLink(url, known) ? `[${text}](${url})` : text));
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_RE = new RegExp(`\\b(${WEEKDAYS.join("|")}|${WEEKDAYS.map((d) => d.slice(0, 3)).join("|")})\\.?,?\\s+(${MONTHS.join("|")}|${MONTHS.map((m) => m.slice(0, 3)).join("|")})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "g");

/** The model is bad at weekdays, so every "Weekday, Month D, YYYY" is corrected here. */
export function fixWeekdays(text: string): string {
  return text.replace(DAY_RE, (all, wd: string, mon: string, day: string, year: string) => {
    const m = MONTHS.findIndex((x) => x.toLowerCase().startsWith(mon.slice(0, 3).toLowerCase()));
    const d = new Date(Date.UTC(+year, m, +day));
    if (m < 0 || d.getUTCDate() !== +day) return all;
    const right = WEEKDAYS[d.getUTCDay()];
    const short = wd.replace(".", "").length === 3;
    return all.replace(wd, short ? right.slice(0, 3) : right);
  });
}

/** Pulls the JSON object out of the model's reply and makes it a safe Email. Returns null if unusable. */
export type AiResult = { email: Email; note: string; template: "newsletter" | "event" | null };
export function parseAiEmail(reply: unknown, current: Email, instruction: string, site: { links: string[]; images: string[] } = { links: [], images: [] }): AiResult | null {
  let obj: unknown = reply;
  if (typeof reply === "string") {
    const a = reply.indexOf("{");
    const b = reply.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    try {
      obj = JSON.parse(reply.slice(a, b + 1));
    } catch {
      return null;
    }
  }
  if (typeof obj === "string") return parseAiEmail(obj, current, instruction, site);
  if (!obj || typeof obj !== "object") return null;
  const root = obj as Record<string, unknown>;
  let e = (root.email && typeof root.email === "object" ? root.email : root) as Record<string, unknown>;
  if (typeof root.email === "string") {
    try {
      e = JSON.parse(root.email) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (!Array.isArray(e.blocks)) return null;

  const known = knownLinks(current, instruction);
  for (const l of site.links) known.add(l);
  const images = new Set([...current.blocks.flatMap((b) => (b.kind === "image" && b.url ? [b.url] : [])), ...site.images]);
  const ids = new Set(current.blocks.map((b) => b.id));
  let n = 0;
  const id = (v: unknown) => (typeof v === "string" && ids.has(v) ? v : `ai${Date.now().toString(36)}${(n++).toString(36)}`);

  const blocks: Block[] = [];
  for (const raw of e.blocks.slice(0, 40)) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const kind = String(r.kind ?? r.type ?? "").toLowerCase().trim();
    switch (kind) {
      case "title":
        blocks.push({ id: id(r.id), kind: "title", text: str(r.text, 120) });
        break;
      case "text":
        blocks.push({ id: id(r.id), kind: "text", heading: str(r.heading, 120), icon: str(r.icon, 4), body: cleanText(str(r.body, 4000), known) });
        break;
      case "details": {
        const rows: Row[] = (Array.isArray(r.rows) ? r.rows : []).slice(0, 15).flatMap((x: unknown) =>
          x && typeof x === "object" ? [{ label: str((x as Row).label, 60), value: cleanText(str((x as Row).value, 300), known) }] : [],
        );
        blocks.push({ id: id(r.id), kind: "details", heading: str(r.heading, 120), icon: str(r.icon, 4), rows });
        break;
      }
      case "image": {
        const url = str(r.url, 600);
        if (!images.has(url)) break; // never a picture the AI made up
        const w = Number(r.width);
        blocks.push({ id: id(r.id), kind: "image", url, alt: str(r.alt, 180), width: Number.isFinite(w) ? Math.max(100, Math.min(564, Math.round(w))) : 564 });
        break;
      }
      case "button":
        blocks.push({ id: id(r.id), kind: "button", label: str(r.label, 60), url: cleanLink(str(r.url, 600), known) });
        break;
      case "divider":
        blocks.push({ id: id(r.id), kind: "divider" });
        break;
    }
  }
  if (!blocks.length && current.blocks.length) return null;
  return {
    email: { subject: str(e.subject, 150) || current.subject, heading: str(e.heading, 120) || current.heading, blocks },
    note: str(root.note, 300),
    template: root.template === "newsletter" || root.template === "event" ? root.template : null,
  };
}

/** Makes sure what the browser sent is shaped like an Email before it goes to the model. */
export function readEmail(v: unknown): Email | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Record<string, unknown>;
  if (!Array.isArray(e.blocks) || e.blocks.length > 60) return null;
  const json = JSON.stringify(v);
  if (json.length > 60_000) return null;
  return { subject: str(e.subject, 150), heading: str(e.heading, 120), blocks: e.blocks as Block[] };
}

/** JSON schema the model must follow (Workers AI JSON mode). */
export const EMAIL_SCHEMA = {
  type: "object",
  properties: {
    template: { type: "string", enum: ["newsletter", "event"] },
    note: { type: "string" },
    email: {
      type: "object",
      properties: {
        subject: { type: "string" },
        heading: { type: "string" },
        blocks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              kind: { type: "string", enum: ["title", "text", "details", "image", "button", "divider"] },
              text: { type: "string" },
              heading: { type: "string" },
              icon: { type: "string" },
              body: { type: "string" },
              rows: { type: "array", items: { type: "object", properties: { label: { type: "string" }, value: { type: "string" } }, required: ["label", "value"] } },
              url: { type: "string" },
              alt: { type: "string" },
              width: { type: "number" },
              label: { type: "string" },
            },
            required: ["kind"],
          },
        },
      },
      required: ["subject", "heading", "blocks"],
    },
  },
  required: ["template", "email"],
};
