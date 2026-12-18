/** Training lessons: the kinds of blocks, checking them, hiding quiz answers, grading, and video links. Shared by the browser and the server. */

export type Block =
  | { id: string; type: "heading"; text: string }
  | { id: string; type: "text"; text: string }
  | { id: string; type: "video"; url: string; caption?: string; transcript?: string }
  | { id: string; type: "image"; file: number; alt: string; caption?: string }
  | { id: string; type: "file"; file: number; label: string }
  | { id: string; type: "quiz"; question: string; choices: string[]; correct: number[]; why?: string }
  | { id: string; type: "scenario"; prompt: string; choices: { text: string; outcome: string; good: boolean }[] }
  | { id: string; type: "cards"; cards: { front: string; back: string }[] }
  | { id: string; type: "task"; text: string; url?: string }
  | { id: string; type: "letter"; from: string; text: string }
  | { id: string; type: "callout"; tone: Tone; title?: string; text: string }
  | { id: string; type: "steps"; title?: string; steps: { title: string; text: string }[] }
  | { id: string; type: "sort"; prompt: string; groups: string[]; items: { text: string; group: number }[] }
  | { id: string; type: "hotspots"; file: number; alt: string; spots: { x: number; y: number; title: string; text: string }[] };

export type Tone = "tip" | "warning" | "fact";
export const TONES: { tone: Tone; label: string }[] = [
  { tone: "tip", label: "Tip" },
  { tone: "warning", label: "Watch out" },
  { tone: "fact", label: "Did you know?" },
];

export type BlockType = Block["type"];

/** What the builder offers, in the order it offers them. */
export const BLOCKS: { type: BlockType; label: string; hint: string }[] = [
  { type: "heading", label: "Heading", hint: "Starts a new part of the lesson." },
  { type: "text", label: "Text", hint: "Paragraphs. **bold**, - lists and links work." },
  { type: "video", label: "Video", hint: "A SharePoint, Stream, YouTube or Vimeo link." },
  { type: "image", label: "Picture", hint: "A JPG, PNG, GIF or WebP." },
  { type: "file", label: "File", hint: "A PDF, slides, document or spreadsheet to download." },
  { type: "quiz", label: "Quiz question", hint: "Graded. Explain why the answer is right." },
  { type: "scenario", label: "Scenario", hint: "“What would you do?” Each choice shows what happens." },
  { type: "cards", label: "Flashcards", hint: "Terms and offices. Click to flip." },
  { type: "task", label: "Go do this", hint: "A step to do outside the lesson, ticked off by the learner." },
  { type: "letter", label: "Note from a predecessor", hint: "Advice from someone who held the position." },
  { type: "callout", label: "Tip or warning", hint: "A colored box: a tip, a watch-out, or a did-you-know." },
  { type: "steps", label: "Step by step", hint: "A process people click through one step at a time." },
  { type: "sort", label: "Sorting game", hint: "Put each item in the right group. Practice, not graded." },
  { type: "hotspots", label: "Clickable picture", hint: "A picture with numbered spots that explain each part." },
];

/** Blocks the learner does something with. Each gets a step of its own in the player. */
export const INTERACTIVE: BlockType[] = ["quiz", "scenario", "cards", "sort", "hotspots", "steps", "task"];

export const LIMITS = { blocks: 80, text: 5000, short: 300, choices: 8, cards: 40, file: 20 * 1024 * 1024 };

export function blank(type: BlockType, id: string): Block {
  switch (type) {
    case "heading":
    case "text":
      return { id, type, text: "" };
    case "video":
      return { id, type, url: "" };
    case "image":
      return { id, type, file: 0, alt: "" };
    case "file":
      return { id, type, file: 0, label: "" };
    case "quiz":
      return { id, type, question: "", choices: ["", ""], correct: [0], why: "" };
    case "scenario":
      return { id, type, prompt: "", choices: [{ text: "", outcome: "", good: true }, { text: "", outcome: "", good: false }] };
    case "cards":
      return { id, type, cards: [{ front: "", back: "" }] };
    case "task":
      return { id, type, text: "" };
    case "letter":
      return { id, type, from: "", text: "" };
    case "callout":
      return { id, type, tone: "tip", title: "", text: "" };
    case "steps":
      return { id, type, title: "", steps: [{ title: "", text: "" }, { title: "", text: "" }] };
    case "sort":
      return { id, type, prompt: "", groups: ["", ""], items: [{ text: "", group: 0 }, { text: "", group: 1 }] };
    case "hotspots":
      return { id, type, file: 0, alt: "", spots: [] };
  }
}

const s = (v: unknown, what: string, max: number, required = true): string => {
  const t = typeof v === "string" ? v.trim() : "";
  if (required && !t) throw new Error(`${what} is empty.`);
  if (t.length > max) throw new Error(`${what} is longer than ${max} characters.`);
  return t;
};
const opt = (v: unknown, what: string, max: number) => s(v, what, max, false) || undefined;
const list = <T>(v: unknown, what: string, min: number, max: number): T[] => {
  if (!Array.isArray(v) || v.length < min) throw new Error(`${what} needs at least ${min}.`);
  if (v.length > max) throw new Error(`${what} can have at most ${max}.`);
  return v as T[];
};
const link = (v: unknown, what: string, required = true) => {
  const u = s(v, what, 1000, required);
  if (u && !/^(https:\/\/|\/portal\/)/.test(u)) throw new Error(`${what} must start with https://`);
  return u;
};

/**
 * Checks a lesson and returns a clean copy. Throws an Error that says which block is wrong.
 * `forDraft` lets empty fields through, so half-written lessons can be saved.
 */
export function readBlocks(value: unknown, forDraft = false): Block[] {
  const blocks = list<Record<string, unknown>>(value ?? [], "The lesson", 0, LIMITS.blocks);
  const ids = new Set<string>();
  return blocks.map((b, i) => {
    const at = `Block ${i + 1}${BLOCKS.find((x) => x.type === b?.type) ? ` (${BLOCKS.find((x) => x.type === b?.type)!.label})` : ""}`;
    try {
      if (!b || typeof b !== "object") throw new Error("It can't be read.");
      const id = s(b.id, "Its id", 40);
      if (ids.has(id)) throw new Error("Its id is used by another block.");
      ids.add(id);
      const req = !forDraft;
      const t = (v: unknown, what: string, max = LIMITS.short) => s(v, what, max, req);
      switch (b.type) {
        case "heading":
          return { id, type: "heading", text: t(b.text, "The heading", 150) };
        case "text":
          return { id, type: "text", text: t(b.text, "The text", LIMITS.text) };
        case "video":
          return { id, type: "video", url: link(b.url, "The video link", req), caption: opt(b.caption, "The caption", LIMITS.short), transcript: opt(b.transcript, "The transcript", LIMITS.text * 4) };
        case "image": {
          const file = Number(b.file) || 0;
          if (req && !file) throw new Error("No picture is uploaded.");
          return { id, type: "image", file, alt: t(b.alt, "The picture description"), caption: opt(b.caption, "The caption", LIMITS.short) };
        }
        case "file": {
          const file = Number(b.file) || 0;
          if (req && !file) throw new Error("No file is uploaded.");
          return { id, type: "file", file, label: t(b.label, "The file label", 150) };
        }
        case "quiz": {
          const choices = list<unknown>(b.choices, "The answers", 2, LIMITS.choices).map((c, j) => t(c, `Answer ${j + 1}`));
          const correct = [...new Set(list<unknown>(b.correct, "The right answers", 0, LIMITS.choices).map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n < choices.length).sort((a, b) => a - b);
          if (req && !correct.length) throw new Error("No right answer is ticked.");
          return { id, type: "quiz", question: t(b.question, "The question", 500), choices, correct, why: opt(b.why, "The explanation", 1000) };
        }
        case "scenario": {
          const choices = list<Record<string, unknown>>(b.choices, "The choices", 2, LIMITS.choices).map((c, j) => ({
            text: t(c?.text, `Choice ${j + 1}`),
            outcome: t(c?.outcome, `What happens after choice ${j + 1}`, 1000),
            good: c?.good === true,
          }));
          return { id, type: "scenario", prompt: t(b.prompt, "The situation", 1000), choices };
        }
        case "cards":
          return { id, type: "cards", cards: list<Record<string, unknown>>(b.cards, "The flashcards", 1, LIMITS.cards).map((c, j) => ({ front: t(c?.front, `Card ${j + 1} front`, 150), back: t(c?.back, `Card ${j + 1} back`, 500) })) };
        case "task":
          return { id, type: "task", text: t(b.text, "The step", 500), url: link(b.url, "The link", false) || undefined };
        case "letter":
          return { id, type: "letter", from: t(b.from, "Who it's from", 150), text: t(b.text, "The note", LIMITS.text) };
        case "callout":
          return { id, type: "callout", tone: TONES.some((x) => x.tone === b.tone) ? (b.tone as Tone) : "tip", title: opt(b.title, "The title", 150), text: t(b.text, "The text", 1500) };
        case "steps":
          return {
            id,
            type: "steps",
            title: opt(b.title, "The title", 150),
            steps: list<Record<string, unknown>>(b.steps, "The steps", 2, 12).map((x, j) => ({ title: t(x?.title, `Step ${j + 1} title`, 150), text: t(x?.text, `Step ${j + 1} text`, 1500) })),
          };
        case "sort": {
          const groups = list<unknown>(b.groups, "The groups", 2, 4).map((g, j) => t(g, `Group ${j + 1}`, 60));
          const items = list<Record<string, unknown>>(b.items, "The items", 2, 16).map((x, j) => {
            const group = Number(x?.group);
            if (!Number.isInteger(group) || group < 0 || group >= groups.length) throw new Error(`Item ${j + 1} isn't in a group.`);
            return { text: t(x?.text, `Item ${j + 1}`, 150), group };
          });
          return { id, type: "sort", prompt: t(b.prompt, "The instructions", 300), groups, items };
        }
        case "hotspots": {
          const file = Number(b.file) || 0;
          if (req && !file) throw new Error("No picture is uploaded.");
          const spots = list<Record<string, unknown>>(b.spots ?? [], "The spots", req ? 1 : 0, 12).map((x, j) => {
            const xy = [Number(x?.x), Number(x?.y)];
            if (xy.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) throw new Error(`Spot ${j + 1} is off the picture.`);
            return { x: Math.round(xy[0] * 10) / 10, y: Math.round(xy[1] * 10) / 10, title: t(x?.title, `Spot ${j + 1} title`, 150), text: t(x?.text, `Spot ${j + 1} text`, 1000) };
          });
          return { id, type: "hotspots", file, alt: t(b.alt, "The picture description"), spots };
        }
        default:
          throw new Error("The portal doesn't know this kind of block.");
      }
    } catch (e) {
      throw new Error(`${at}: ${(e as Error).message.replace(/^./, (c) => c.toLowerCase())}`);
    }
  });
}

export type Learner = Exclude<Block, { type: "quiz" }> | { id: string; type: "quiz"; question: string; choices: string[]; multiple: boolean };

/** What a learner's browser gets: quiz questions without the answers or the explanation. */
export const forLearner = (blocks: Block[]): Learner[] =>
  blocks.map((b) => (b.type === "quiz" ? { id: b.id, type: "quiz", question: b.question, choices: b.choices, multiple: b.correct.length > 1 } : b));

export const quizzes = (blocks: Block[]) => blocks.filter((b): b is Extract<Block, { type: "quiz" }> => b.type === "quiz");
export const fileIds = (blocks: Block[]) => blocks.flatMap((b) => (b.type === "image" || b.type === "file" || b.type === "hotspots") && b.file ? [b.file] : []);

export type Step = { blocks: Block[]; kind: "read" | BlockType };

/**
 * Splits a lesson into the steps the player shows one at a time: a heading starts a new step,
 * reading blocks gather under it, and each interactive block stands on its own.
 */
export function toSteps<B extends { type: string }>(blocks: B[]): { blocks: B[]; kind: string }[] {
  const steps: { blocks: B[]; kind: string }[] = [];
  for (const b of blocks) {
    const interactive = (INTERACTIVE as string[]).includes(b.type);
    const last = steps[steps.length - 1];
    if (interactive) {
      // A heading or short intro just before an activity stays with it.
      if (last && last.kind === "read" && last.blocks.length <= 2 && last.blocks.every((x) => x.type === "heading" || x.type === "text")) {
        last.blocks.push(b);
        last.kind = b.type;
      } else steps.push({ blocks: [b], kind: b.type });
    } else if (b.type === "heading" || !last || last.kind !== "read") steps.push({ blocks: [b], kind: "read" });
    else last.blocks.push(b);
  }
  return steps;
}

export type Graded = { id: string; right: boolean; correct: number[]; why: string | null };

/** Marks each quiz question. A question is right only when exactly the right answers are chosen. */
export function grade(blocks: Block[], answers: Record<string, unknown>, passScore: number) {
  const results: Graded[] = quizzes(blocks).map((q) => {
    const given = Array.isArray(answers[q.id]) ? [...new Set((answers[q.id] as unknown[]).map(Number))].sort((a, b) => a - b) : [];
    return { id: q.id, right: given.length === q.correct.length && given.every((n, i) => n === q.correct[i]), correct: q.correct, why: q.why ?? null };
  });
  const score = results.length ? Math.round((100 * results.filter((r) => r.right).length) / results.length) : 100;
  return { results, score, passed: score >= passScore };
}

/** Kinds of training, in the order the Training page shows them. Training with no category shows last. */
export const CATEGORIES = [
  { key: "essentials", label: "Board essentials", blurb: "For everyone on the board, in your first month." },
  { key: "department", label: "Your department and role", blurb: "How your position does its work." },
  { key: "safety", label: "Before your first event", blurb: "Emergencies, weather and keeping people safe." },
  { key: "teamwork", label: "Working together", blurb: "Leadership, teamwork and running good meetings." },
  { key: "transition", label: "Handing over", blurb: "For incoming and outgoing officers." },
  { key: "howto", label: "Quick how-tos", blurb: "Two-minute answers: printing, the lounge, keys and more." },
  { key: "admin", label: "Building training", blurb: "For admins who make and assign training." },
] as const;
export type Category = (typeof CATEGORIES)[number]["key"];
export const isCategory = (v: unknown): v is Category => CATEGORIES.some((c) => c.key === v);

/**
 * When a training is due for one person. "Within N days of joining" counts from when they were added to the portal,
 * and takes the place of a fixed date when both are set, so people who join late aren't overdue on day one.
 */
export function personalDue(dueOn: string | null | undefined, dueDays: number | null | undefined, joined: string | null | undefined): string | null {
  if (dueDays && joined && /^\d{4}-\d{2}-\d{2}/.test(joined)) {
    const d = new Date(`${joined.slice(0, 10)}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dueDays);
    return d.toISOString().slice(0, 10);
  }
  return dueOn ?? null;
}

/** Whether a training is for someone in this department. No departments means everyone. */
export const forDepartment = (departments: string | null, department: string | null) =>
  !departments || departments.split(",").some((d) => d.trim().toLowerCase() === (department ?? "").toLowerCase());

/**
 * How to show a video link: inside the lesson when the site allows it, otherwise as a link out.
 * SharePoint and Stream videos play inside only with their embed link (Share → Embed in SharePoint).
 */
export function videoEmbed(url: string): { embed: string | null; host: string } {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { embed: null, host: "" };
  }
  const host = u.hostname.replace(/^www\./, "");
  if (u.protocol !== "https:") return { embed: null, host };
  const yt = host === "youtu.be" ? u.pathname.slice(1) : /(^|\.)youtube\.com$/.test(host) ? (u.searchParams.get("v") ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{6,})/)?.[1] ?? null) : null;
  if (yt && /^[\w-]{6,20}$/.test(yt)) return { embed: `https://www.youtube-nocookie.com/embed/${yt}?rel=0`, host: "YouTube" };
  const vimeo = host === "vimeo.com" ? u.pathname.match(/^\/(\d+)/)?.[1] : host === "player.vimeo.com" ? u.pathname.match(/^\/video\/(\d+)/)?.[1] : null;
  if (vimeo) return { embed: `https://player.vimeo.com/video/${vimeo}`, host: "Vimeo" };
  if (/\.sharepoint\.com$/.test(host)) return { embed: /\/_layouts\/15\/embed\.aspx$/i.test(u.pathname) ? u.href : null, host: "SharePoint" };
  if (host === "web.microsoftstream.com") return { embed: /^\/embed\//.test(u.pathname) ? u.href : null, host: "Microsoft Stream" };
  return { embed: null, host };
}

/** File types a lesson can hold, read from the first bytes so a renamed file can't pretend. */
export function sniffTraining(b: Uint8Array, name: string): { type: string; image: boolean } | null {
  const at = (i: number, str: string) => [...str].every((ch, j) => b[i + j] === ch.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: "image/jpeg", image: true };
  if (b[0] === 0x89 && at(1, "PNG")) return { type: "image/png", image: true };
  if (at(0, "GIF8")) return { type: "image/gif", image: true };
  if (at(0, "RIFF") && at(8, "WEBP")) return { type: "image/webp", image: true };
  if (at(0, "%PDF-")) return { type: "application/pdf", image: false };
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) {
    const ext = name.toLowerCase().match(/\.(pptx|docx|xlsx)$/)?.[1];
    const office: Record<string, string> = {
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
    return ext ? { type: office[ext], image: false } : null;
  }
  return null;
}
