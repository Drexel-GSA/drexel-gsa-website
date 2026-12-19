/** "Send to an advisor": who a request is about, the roster spreadsheet, and the email draft. No network or React here. */

export type AskPerson = {
  id: number;
  name: string;
  email: string;
  title: string | null;
  department: string | null;
  college: string | null;
  level: string | null;
  graduation: string | null;
  active: number;
  /** The open office access record, if any: requested, active or removing. */
  office: { space: string; status: string; reason: string | null } | null;
  /** Systems with access recorded as open in the Access register. */
  systems: string[];
};
export type Advisor = { id: number; name: string; title: string | null; office: string | null; email: string | null; phone: string | null; handles: string | null; notes: string | null; active: number };

export type Ask = {
  id: string;
  title: string;
  /** Matched against what each advisor handles, to suggest who to send it to. */
  topic: string;
  subject: string;
  intro: string;
  /** Why this person is at the top of the list, or null when the request isn't about them. */
  need: (p: AskPerson) => string | null;
  /** Former members only matter when access has to be taken back. */
  former?: boolean;
};

const has = (p: AskPerson, system: string) => p.systems.some((s) => s.toLowerCase() === system.toLowerCase());

export const ASKS: Ask[] = [
  {
    id: "office",
    title: "Office access for board members",
    topic: "office",
    subject: "GSA office access request",
    intro: "The GSA board would like to request office access for the board members listed below.",
    need: (p) => (p.active && p.office?.status === "requested" ? `Needs access to ${p.office.space}${p.office.reason ? ` (${p.office.reason})` : ""}` : null),
  },
  {
    id: "office-remove",
    title: "Remove office access",
    topic: "office",
    subject: "GSA office access: please remove",
    intro: "The people listed below have left the GSA board or no longer need office access. Could their access please be removed?",
    need: (p) => (p.office?.status === "removing" || (!p.active && p.office?.status === "active") ? `Remove access to ${p.office.space}` : null),
    former: true,
  },
  {
    id: "dragonlink",
    title: "DragonLink officer update",
    topic: "dragonlink",
    subject: "GSA officer list update on DragonLink",
    intro: "Could the GSA officer list on DragonLink be updated as follows?",
    need: (p) => (p.active && !has(p, "DragonLink") ? "Add as an officer" : !p.active && has(p, "DragonLink") ? "Remove as an officer" : null),
    former: true,
  },
  {
    id: "roster",
    title: "Current board roster",
    topic: "roster",
    subject: "GSA board roster",
    intro: "Please find the current GSA board roster attached.",
    need: () => null,
  },
];

export const HEADER = ["Request", "Name", "Position", "Department", "Drexel email", "College and program", "Degree", "Expected graduation", "Office access", "On the board"];

/** The roster for one request: the people it is about first, then everyone else on the board. */
export function rosterRows(ask: Ask, people: AskPerson[]) {
  const included = people.filter((p) => p.active || (ask.former && ask.need(p)));
  const withNeed = included.map((p) => ({ p, need: ask.need(p) }));
  const sorted = [...withNeed.filter((x) => x.need), ...withNeed.filter((x) => !x.need)];
  const rows = sorted.map(({ p, need }) => [
    need ?? "",
    p.name,
    p.title ?? "",
    p.department ?? "",
    p.email,
    p.college ?? "",
    p.level ?? "",
    p.graduation ?? "",
    p.office ? `${p.office.space}: ${p.office.status === "active" ? "has access" : p.office.status === "requested" ? "requested" : "being removed"}` : "",
    p.active ? "Yes" : "Left the board",
  ]);
  return { rows, flagged: withNeed.filter((x) => x.need).length };
}

/** Advisors whose "handles" mention the request's topic come first. */
export function suggest(ask: Ask, advisors: Advisor[]) {
  const fits = (a: Advisor) => (a.handles ?? "").toLowerCase().includes(ask.topic);
  return advisors.filter((a) => a.active).sort((a, b) => Number(fits(b)) - Number(fits(a)) || a.name.localeCompare(b.name));
}

export function draft(ask: Ask, people: AskPerson[], advisor: Pick<Advisor, "name"> | null, me: { name: string; title: string | null }) {
  const list = people.flatMap((p) => {
    const need = ask.need(p);
    return need && (p.active || ask.former) ? [`- ${p.name}${p.title ? `, ${p.title}` : ""} (${p.email}): ${need}`] : [];
  });
  const greeting = advisor ? `Dear ${advisor.name.trim()},` : "Hello,";
  const lines = [
    greeting,
    "",
    "I hope you are well.",
    ask.intro,
    ...(ask.id === "roster" ? [] : ["", ...(list.length ? list : ["(No one is waiting on this right now.)"])]),
    "",
    ask.id === "roster" ? "Each person's position, department, program and expected graduation are included." : "The attached spreadsheet has the full board roster, with these people at the top.",
    "",
    "Thank you,",
    me.name,
    `${me.title ? `${me.title}, ` : ""}Graduate Student Association, Drexel University`,
  ];
  return { subject: ask.subject, body: lines.join("\n"), count: list.length };
}
