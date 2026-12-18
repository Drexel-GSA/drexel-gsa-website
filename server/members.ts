import type { D1Database } from "./types.ts";

/** How many active admins the roster has. The portal never lets this drop to zero. */
export async function activeAdminCount(db: D1Database) {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM members WHERE role = 'admin' AND active = 1").first<{ n: number }>();
  return row?.n ?? 0;
}

