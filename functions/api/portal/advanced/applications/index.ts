import { HttpError, json, portal, requireAdmin } from "../../../../../server/advanced/http.ts";
import { APP_COLUMNS, purgeApplications } from "../../../../../server/advanced/applications.ts";

/** GET /api/portal/applications (admin): every application, newest first. Clears out old ones' details first. */
export const onRequestGet = portal(async ({ env, data }) => {
  requireAdmin(data.member);
  if (!env.DB) throw new HttpError(503, "No database.");
  await purgeApplications(env.DB, env.TRAINING);
  const { results } = await env.DB.prepare(`SELECT ${APP_COLUMNS} FROM applications ORDER BY created_at DESC, id DESC LIMIT 300`).all();
  return json({ applications: results, resumes: Boolean(env.TRAINING) });
});
