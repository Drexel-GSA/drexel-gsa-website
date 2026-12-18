/**
 * "Ask AI" for the email builder. Workers AI gets the current email as JSON plus what the person typed,
 * and returns a new email. Everything it returns is checked here before the browser sees it:
 * only known block kinds, sane lengths, and no links or pictures that weren't already in the email
 * or in what the person typed (so it can't invent a ticket link or an image).
 */
import type { Block, Email, Row } from "../web/lib/email.ts";

export const MAX_INSTRUCTION = 12_000;
export const DEFAULT_EMAIL_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export function systemPrompt(): string {
  return [
    "You edit emails for the Drexel University Graduate Student Association (GSA). You reply with JSON only.",
    'The email is {"subject": string, "heading": string, "blocks": Block[]}. Block kinds:',
    '- {"kind":"title","text"}: a yellow-on-blue section title.',
    '- {"kind":"text","heading","icon","body"}: icon is one emoji or "". body is plain text; **bold**, *italic*, [text](https://link), lines starting "- " are bullets, a blank line starts a paragraph.',
    '- {"kind":"details","heading","icon","rows":[{"label","value"}]}: label/value lines such as Date, Time, Location, Price.',
    '- {"kind":"image","url","alt","width"}: keep existing images; never invent image URLs.',
    '- {"kind":"button","label","url"}: a yellow button.',
    '- {"kind":"divider"}.',
    "Rules:",
    "- Apply the person's request to the current email and return the whole updated email.",
    "- Use only facts from the current email and the person's message. Never invent dates, times, prices, places, names, emails or links. If something is missing, leave the value empty.",
    "- Links must be https:// or mailto: and must come from the current email or the person's message.",
    "- Keep the GSA's warm, clear tone. Short sentences. Start event and newsletter emails with \"Dear Graduate Students,\" unless told otherwise.",
    "- Do not add a Campus Resources section or the standard footer; they are added automatically.",
    "- Keep the ids of blocks you keep. New blocks need no id.",
    'Reply with exactly one JSON object: {"email": {...}, "note": "one short sentence on what you changed"}.',
  ].join("\n");
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, max) : "");
const URL_RE = /(https:\/\/[^\s"<>)\]]+|mailto:[^\s"<>)\]]+)/gi;

/** Every link or address the person already gave us. */
export function knownLinks(current: Email, instruction: string): Set<string> {
  const all = JSON.stringify(current) + "\n" + instruction;
  const out = new Set<string>();
  for (const m of all.matchAll(URL_RE)) out.add(m[1].replace(/[.,;:!?]+$/, ""));
  for (const m of instruction.matchAll(/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g)) out.add(`mailto:${m[0]}`);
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

/** Pulls the JSON object out of the model's reply and makes it a safe Email. Returns null if unusable. */
export function parseAiEmail(reply: unknown, current: Email, instruction: string): { email: Email; note: string } | null {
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
  if (typeof obj === "string") return parseAiEmail(obj, current, instruction);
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
  const images = new Set(current.blocks.flatMap((b) => (b.kind === "image" && b.url ? [b.url] : [])));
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
  required: ["email"],
};
