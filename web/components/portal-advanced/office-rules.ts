/** Office access rules, shared by the page (browser) and the API (server/office.ts). No network or React here. */

export const SPACES = ["GSA Office", "GSA Lounge", "Storage room"] as const;
export const KINDS = ["card", "key", "code"] as const;
export const STATUSES = ["requested", "active", "removing", "removed", "declined", "withdrawn"] as const;
export type Kind = (typeof KINDS)[number];
export type Status = (typeof STATUSES)[number];

export const KIND_LABEL: Record<Kind, string> = { card: "ID card swipe", key: "Physical key", code: "Door code" };
export const STATUS_LABEL: Record<Status, string> = {
  requested: "Requested",
  active: "Has access",
  removing: "Being removed",
  removed: "Removed",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

/** Requested, held, or still to be taken back. */
export const OPEN: readonly Status[] = ["requested", "active", "removing"];

/** Where an admin may move a record. Closed records stay closed: a new request starts a new record. */
const NEXT: Record<Status, readonly Status[]> = {
  requested: ["active", "declined", "withdrawn"],
  active: ["removing", "removed"],
  removing: ["removed", "active"],
  removed: [],
  declined: [],
  withdrawn: [],
};
export const canMove = (from: Status, to: Status) => NEXT[from].includes(to);

/** The board's year ends June 30, so access is reviewed then unless someone picks another date. */
export function termEnd(today: string) {
  const [y, m] = today.split("-").map(Number);
  return `${m <= 6 ? y : y + 1}-06-30`;
}

export type OfficeRow = {
  id: number;
  member_id: number;
  member_name: string;
  member_active: number;
  space: string;
  kind: Kind;
  status: Status;
  key_number: string | null;
  review_on: string | null;
  reason: string | null;
  notes: string | null;
  requested_at: string;
  requested_by: string;
  granted_at: string | null;
  granted_by: string | null;
  closed_at: string | null;
  closed_by: string | null;
};

/** What an admin should act on: requests to answer, access to take back, and reviews that are due. */
export function officeToDo(rows: Pick<OfficeRow, "status" | "member_active" | "review_on">[], today: string) {
  const waiting = rows.filter((r) => r.status === "requested").length;
  const toRemove = rows.filter((r) => r.status === "removing" || (r.status === "active" && !r.member_active)).length;
  const review = rows.filter((r) => r.status === "active" && r.member_active && r.review_on && r.review_on < today).length;
  return { waiting, toRemove, review };
}
