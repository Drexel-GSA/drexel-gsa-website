/**
 * Sponsored-organization awards for the public website: only years Finance has published, and only the name,
 * tier and award. Requests, cuts, reasons, reviewers, notes and account numbers never leave the portal.
 */
import { afterCuts } from "../web/components/portal-advanced/finance-rules.ts";
import type { D1Database } from "./types.ts";

export type PublicAwardYear = { label: string; starts_on: string; total_cents: number; orgs: { name: string; short: string | null; tier: number | null; award_cents: number }[] };

type Row = { label: string; starts_on: string; name: string; short: string | null; tier: number | null; requested_cents: number | null; cut_pct: number | null; other_cut_cents: number | null; final_cents: number | null };

export async function publicAwards(db: D1Database): Promise<PublicAwardYear[]> {
  const rows = (await db.prepare(
    `SELECT y.label, y.starts_on, o.name, o.short, oy.tier, oy.requested_cents, oy.cut_pct, oy.other_cut_cents, oy.final_cents
       FROM fin_years y JOIN fin_org_years oy ON oy.year_id = y.id JOIN fin_orgs o ON o.id = oy.org_id
      WHERE y.awards_public = 1
      ORDER BY y.starts_on DESC, o.name COLLATE NOCASE`).all<Row>()).results;
  const years = new Map<string, PublicAwardYear>();
  for (const r of rows) {
    const award = r.final_cents ?? afterCuts(r);
    if (award == null || award <= 0) continue;
    const y = years.get(r.label) ?? { label: r.label, starts_on: r.starts_on, total_cents: 0, orgs: [] };
    y.orgs.push({ name: r.name, short: r.short, tier: r.tier, award_cents: award });
    y.total_cents += award;
    years.set(r.label, y);
  }
  return [...years.values()];
}
