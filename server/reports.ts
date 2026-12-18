export type Report = {
  department: string;
  period: string;
  summary: string;
  wins: string | null;
  blockers: string | null;
  events_held: number | null;
  attendance: number | null;
  spend_cents: number | null;
  submitted_by: string;
  updated_at: string;
};

export type Rollup = {
  period: string;
  submitted: string[];
  missing: string[];
  totals: { events_held: number; attendance: number; spend_cents: number };
  markdown: string;
};

const money = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function monthName(period: string) {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Combines one month's department reports into totals and a digest ready to paste into Teams or email. */
export function buildRollup(period: string, reports: Report[], departments: string[]): Rollup {
  const sorted = [...reports].sort((a, b) => a.department.localeCompare(b.department));
  const submitted = sorted.map((r) => r.department);
  const missing = [...new Set(departments)].filter((d) => !submitted.includes(d)).sort();
  const totals = sorted.reduce(
    (t, r) => ({
      events_held: t.events_held + (r.events_held ?? 0),
      attendance: t.attendance + (r.attendance ?? 0),
      spend_cents: t.spend_cents + (r.spend_cents ?? 0),
    }),
    { events_held: 0, attendance: 0, spend_cents: 0 },
  );

  const lines = [
    `# GSA department updates: ${monthName(period)}`,
    "",
    `${submitted.length} of ${submitted.length + missing.length} departments reported. ` +
      `${totals.events_held} events, ${totals.attendance} attendees, ${money(totals.spend_cents)} spent.`,
  ];
  if (missing.length) lines.push("", `Not yet reported: ${missing.join(", ")}.`);
  for (const r of sorted) {
    lines.push("", `## ${r.department}`, "", r.summary);
    if (r.wins) lines.push("", `**Wins:** ${r.wins}`);
    if (r.blockers) lines.push("", `**Blockers:** ${r.blockers}`);
    const nums = [
      r.events_held != null && `${r.events_held} events`,
      r.attendance != null && `${r.attendance} attendees`,
      r.spend_cents != null && `${money(r.spend_cents)} spent`,
    ].filter(Boolean);
    if (nums.length) lines.push("", nums.join(" · "));
  }
  return { period, submitted, missing, totals, markdown: lines.join("\n") };
}

