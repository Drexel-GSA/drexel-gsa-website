import type { D1Database } from "./types.ts";

/**
 * The GSA's own account. It is always an admin and can't be demoted, deactivated or offboarded, so the portal never
 * depends on one person: whoever holds the GSA mailbox can always get in and hand admin rights to the next board.
 * It is let in as an admin the first time it signs in, with no setting needed.
 */
export const PERMANENT_ADMIN = "gsa@drexel.edu";
export const isPermanentAdmin = (email: string | null | undefined) => (email ?? "").trim().toLowerCase() === PERMANENT_ADMIN;
export const PERMANENT_ADMIN_MESSAGE = `${PERMANENT_ADMIN} is the GSA's permanent admin account, so it always stays an active admin.`;

/** How many active admins the roster has. The portal never lets this drop to zero. */
export async function activeAdminCount(db: D1Database) {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM members WHERE role = 'admin' AND active = 1").first<{ n: number }>();
  return row?.n ?? 0;
}
