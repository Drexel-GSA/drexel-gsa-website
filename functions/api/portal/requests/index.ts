import { HttpError, json, portal } from "../../../../server/http.ts";
import { REQUEST_KINDS, REQUEST_STATUSES } from "../../../../server/requests.ts";

/** GET /api/portal/requests?status=&kind= : the request inbox, newest first (max 200). */
export const onRequestGet = portal(async ({ env, request }) => {
  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  const kind = url.searchParams.get("kind");
  const where: string[] = [];
  const binds: unknown[] = [];
  if (status) {
    if (status === "open") where.push("status IN ('new', 'triage')");
    else if ((REQUEST_STATUSES as readonly string[]).includes(status)) {
      binds.push(status);
      where.push(`status = ?${binds.length}`);
    } else throw new HttpError(400, "Unknown status.");
  }
  if (kind) {
    if (!(REQUEST_KINDS as readonly string[]).includes(kind)) throw new HttpError(400, "Unknown kind.");
    binds.push(kind);
    where.push(`kind = ?${binds.length}`);
  }
  const { results } = await env.DB.prepare(
    `SELECT * FROM requests ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC, id DESC LIMIT 200`,
  )
    .bind(...binds)
    .all();
  const countsQuery=env.DB.prepare("SELECT status, COUNT(*) AS n FROM requests"+(kind?" WHERE kind=?1":"")+" GROUP BY status");
  const counts = await (kind?countsQuery.bind(kind):countsQuery).all<{ status: string; n: number }>();
  return json({ requests: results, counts: Object.fromEntries(counts.results.map((c) => [c.status, c.n])) });
});

