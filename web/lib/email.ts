import { SHELL_HEAD, SHELL_TAIL } from "./email-shell.ts";

/**
 * Builds a GSA email as one HTML file for Maestro, using the Communications team's template.
 * Everything typed is escaped. Links must be https:// or mailto:. Images must be hosted (https),
 * because email clients block attached or base64 pictures.
 */

export type Row = { label: string; value: string };
export type Block =
  | { id: string; kind: "title"; text: string }
  | { id: string; kind: "image"; url: string; alt: string; width: number }
  | { id: string; kind: "text"; heading: string; icon: string; body: string }
  | { id: string; kind: "details"; heading: string; icon: string; rows: Row[] }
  | { id: string; kind: "button"; label: string; url: string }
  | { id: string; kind: "divider" };
export type Email = { subject: string; heading: string; blocks: Block[] };
export type Links = { site: string; linktree: string };

export const DEFAULT_LINKS: Links = { site: "https://drexelgsa.pages.dev", linktree: "https://drexelgsa.pages.dev" };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function safeUrl(u: string, images = false): string | null {
  const v = u.trim();
  if (/^https:\/\/[^\s"<>]+$/i.test(v)) return v;
  if (!images && /^mailto:[^\s"<>@]+@[^\s"<>]+$/i.test(v)) return v;
  return null;
}

const A = "mso-line-height-rule:exactly;-ms-text-size-adjust:100%;-webkit-text-size-adjust:100%;";
const T = "border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;-ms-text-size-adjust:100%;-webkit-text-size-adjust:100%;";
const LINK = `${A}font-weight:bold;text-decoration:underline;color:#02639A;`;

/** **bold**, *italic* and [text](https://…) inside a line. */
export function inline(raw: string): string {
  let s = esc(raw);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, text: string, url: string) => {
    const u = safeUrl(url.replace(/&amp;/g, "&"));
    return u ? `<a href="${esc(u)}" target="_blank" style="${LINK}">${text}</a>` : all;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  return s;
}

/** Lines become <br>, blank lines a gap, "- " lines bullets. */
export function body(raw: string): string {
  return raw
    .replace(/\r/g, "")
    .trim()
    .split(/\n{2,}/)
    .map((para) => para.split("\n").map((l) => (/^\s*[-*] /.test(l) ? `&bull; ${inline(l.replace(/^\s*[-*] /, ""))}` : inline(l))).join("<br>"))
    .join("<br><br>");
}

const wrapText = (inner: string, color = "#000000") =>
  `<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnTextBlock" style="${T}min-width:100%;"><tbody class="mcnTextBlockOuter"><tr><td valign="top" class="mcnTextBlockInner" style="${A}padding-top:9px;"><table align="left" border="0" cellpadding="0" cellspacing="0" style="${T}float:left;max-width:100%;min-width:100%;" width="100%" class="mcnTextContentContainer"><tbody><tr><td valign="top" class="mcnTextContent" style="${A}word-break:break-word;font-family:Helvetica;font-size:12px;line-height:150%;text-align:left;padding:0px 18px 9px;color:${color};"><div style="line-height:140%;text-align:left;overflow-wrap:break-word;"><p style="margin:10px 0;padding:0;font-family:Helvetica;font-size:16px;line-height:150%;text-align:left;color:${color};">${inner}</p></div></td></tr></tbody></table></td></tr></tbody></table>`;

const head = (icon: string, heading: string) =>
  heading.trim() ? `${icon.trim() ? `${esc(icon.trim())} ` : ""}<span style="font-size:18px"><strong>${esc(heading.trim())}</strong></span><br><br>` : "";

function block(b: Block): string {
  switch (b.kind) {
    case "title":
      return b.text.trim()
        ? wrapText(`<u><span style="font-size:20px"><strong><span style="background-color:#02639a;color:#FFD249">${esc(b.text.trim())}</span></strong></span></u>`, "#FFD249")
        : "";
    case "image": {
      const u = safeUrl(b.url, true);
      if (!u) return "";
      const w = Math.max(100, Math.min(564, Math.round(b.width) || 564));
      return `<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnImageBlock" style="${T}min-width:100%;"><tbody class="mcnImageBlockOuter"><tr><td valign="top" style="${A}padding:9px;" class="mcnImageBlockInner"><table align="left" width="100%" border="0" cellpadding="0" cellspacing="0" class="mcnImageContentContainer" style="${T}float:left;min-width:100%;"><tbody><tr><td class="mcnImageContent" valign="top" style="${A}padding-right:9px;padding-left:9px;padding-top:0;padding-bottom:0;text-align:center;"><img align="center" alt="${esc(b.alt)}" src="${esc(u)}" width="${w}" class="mcnImage" style="border:0;height:auto;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;vertical-align:bottom;display:inline;max-width:${w}px;width:100%;"></td></tr></tbody></table></td></tr></tbody></table>`;
    }
    case "text":
      return b.heading.trim() || b.body.trim() ? wrapText(head(b.icon, b.heading) + body(b.body)) : "";
    case "details": {
      const rows = b.rows.filter((r) => r.label.trim() || r.value.trim());
      if (!rows.length && !b.heading.trim()) return "";
      return wrapText(head(b.icon, b.heading) + rows.map((r) => `${r.label.trim() ? `<strong>${esc(r.label.trim().replace(/:$/, ""))}:</strong> ` : ""}${inline(r.value.trim())}`).join("<br>"));
    }
    case "button": {
      const u = safeUrl(b.url);
      if (!u || !b.label.trim()) return "";
      return `<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnButtonBlock" style="${T}min-width:100%;"><tbody class="mcnButtonBlockOuter"><tr><td style="${A}padding-top:9px;padding-right:18px;padding-bottom:9px;padding-left:18px;" valign="top" align="center" class="mcnButtonBlockInner"><table border="0" cellpadding="0" cellspacing="0" class="mcnButtonContentContainer" style="mso-table-lspace:0pt;mso-table-rspace:0pt;-ms-text-size-adjust:100%;-webkit-text-size-adjust:100%;border-radius:10px;background-color:#FFC600;border-collapse:separate;"><tbody><tr><td align="center" valign="middle" class="mcnButtonContent" style="${A}font-family:Arial;font-size:18px;padding:18px;"><a class="mcnButton" title="${esc(b.label.trim())}" href="${esc(u)}" target="_blank" style="${A}display:block;font-weight:bold;letter-spacing:normal;line-height:100%;text-align:center;text-decoration:none;color:#07294E;">${esc(b.label.trim())}</a></td></tr></tbody></table></td></tr></tbody></table>`;
    }
    case "divider":
      return `<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnDividerBlock" style="${T}min-width:100%;table-layout:fixed;"><tbody class="mcnDividerBlockOuter"><tr><td class="mcnDividerBlockInner" style="${A}min-width:100%;padding:9px 18px;"><table class="mcnDividerContent" border="0" cellpadding="0" cellspacing="0" width="100%" style="${T}min-width:100%;border-top:2px solid #EAEAEA;"><tbody><tr><td style="${A}"><span></span></td></tr></tbody></table></td></tr></tbody></table>`;
  }
}

/** Problems to fix before the HTML goes to Maestro. */
export function emailProblems(e: Email): string[] {
  const out: string[] = [];
  if (!e.subject.trim()) out.push("Add a subject line.");
  if (!e.heading.trim()) out.push("Add the heading shown under the banner.");
  e.blocks.forEach((b, i) => {
    const n = `Block ${i + 1}`;
    if (b.kind === "image" && b.url.trim() && !safeUrl(b.url, true)) out.push(`${n}: the picture link must start with https://.`);
    if (b.kind === "image" && !b.url.trim()) out.push(`${n}: upload a picture or remove the block.`);
    if (b.kind === "image" && b.url.trim() && !b.alt.trim()) out.push(`${n}: describe the picture for people who can't see it.`);
    if (b.kind === "button" && !safeUrl(b.url)) out.push(`${n}: the button needs a link starting with https:// or mailto:.`);
    if (b.kind === "button" && !b.label.trim()) out.push(`${n}: the button needs a label.`);
    const text = b.kind === "text" ? b.body : b.kind === "details" ? b.rows.map((r) => r.value).join("\n") : "";
    for (const m of text.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) if (!safeUrl(m[1])) out.push(`${n}: the link "${m[1]}" must start with https:// or mailto:.`);
  });
  return out;
}

export function buildEmail(e: Email, links: Links = DEFAULT_LINKS): string {
  const site = safeUrl(links.site) ?? DEFAULT_LINKS.site;
  const tree = safeUrl(links.linktree) ?? site;
  return (
    SHELL_HEAD.replace("{{SUBJECT}}", esc(e.subject.trim())).replace("{{HEADING}}", esc(e.heading.trim())) +
    e.blocks.map(block).join("\n") +
    SHELL_TAIL.replace("{{SITE}}", esc(site.replace(/\/$/, ""))).replace("{{LINKTREE}}", esc(tree))
  );
}

let n = 0;
export const newId = () => `b${Date.now().toString(36)}${(n++).toString(36)}`;

export function blank(kind: Block["kind"]): Block {
  const id = newId();
  switch (kind) {
    case "title": return { id, kind, text: "" };
    case "image": return { id, kind, url: "", alt: "", width: 564 };
    case "text": return { id, kind, heading: "", icon: "", body: "" };
    case "details": return { id, kind, heading: "Date & Time", icon: "📅", rows: [{ label: "Date", value: "" }, { label: "Time", value: "" }, { label: "Location", value: "" }] };
    case "button": return { id, kind, label: "", url: "" };
    case "divider": return { id, kind };
  }
}

/** Starting points that follow the Comms templates. */
export function preset(kind: "event" | "newsletter"): Email {
  const t = (heading: string, icon: string, body: string): Block => ({ ...(blank("text") as Extract<Block, { kind: "text" }>), heading, icon, body });
  if (kind === "event") {
    return {
      subject: "",
      heading: "",
      blocks: [
        { ...(blank("title") as Extract<Block, { kind: "title" }>), text: "Event name" },
        blank("image"),
        t("", "", "Dear Graduate Students,\n\nOne or two lines on why they should come."),
        blank("details"),
        t("About the Event", "", "What happens, what's included, who it's for."),
        { ...(blank("details") as Extract<Block, { kind: "details" }>), heading: "Tickets & Pricing", icon: "🎟", rows: [{ label: "Drexel Students", value: "" }, { label: "Guests", value: "" }] },
        { ...(blank("button") as Extract<Block, { kind: "button" }>), label: "🎟 Get Your Tickets" },
        t("Important Information", "⚠", "**Guest Policy:** \n**Refund Policy:** "),
        t("", "", "Questions? Reach us at [gsa@drexel.edu](mailto:gsa@drexel.edu). See you there! 🎉"),
      ],
    };
  }
  const month = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "America/New_York" }).format(new Date());
  return {
    subject: `GSA Monthly Newsletter: ${month} Edition`,
    heading: `${month} Newsletter`,
    blocks: [
      t("", "", "Dear Graduate Students,\n\nA short hello and what's happening this month."),
      { ...(blank("title") as Extract<Block, { kind: "title" }>), text: "Events this month" },
      t("1. Event name", "", "One or two lines about it."),
      { ...(blank("details") as Extract<Block, { kind: "details" }>), heading: "", icon: "", rows: [{ label: "Date", value: "" }, { label: "Time", value: "" }] },
      blank("divider"),
      { ...(blank("title") as Extract<Block, { kind: "title" }>), text: "Campus Resources" },
      t("", "", "- Resource one\n- Resource two"),
    ],
  };
}
