import { audit } from "../../../../server/guard.ts";
import { json, portal, readJson } from "../../../../server/http.ts";
import { date, email, oneOf, str } from "../../../../server/validate.ts";

export const CATEGORIES = ["finance", "events", "governance", "comms", "other"] as const;

/** GET /api/portal/deadlines?include_done=1 : open deadlines, soonest first (done ones too when asked). */
export const onRequestGet = portal(async ({ env, request }) => {
  const includeDone = new URL(request.url).searchParams.get("include_done") === "1";
  const { results } = await env.DB.prepare(
    `SELECT * FROM deadlines ${includeDone ? "" : "WHERE done_at IS NULL"} ORDER BY done_at IS NOT NULL, due_on, id LIMIT 300`,
  ).all();
  return json({ deadlines: results, categories: CATEGORIES });
});

/** POST /api/portal/deadlines : add a deadline. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  const body = await readJson(request);
  const values = {
    title: str(body, "title", { max: 200, required: true }),
    category: oneOf(body, "category", CATEGORIES, true),
    due_on: date(body, "due_on", true),
    department: str(body, "department", { max: 100 }),
    owner_email: email(body, "owner_email"),
    notes: str(body, "notes", { max: 1000 }),
  };
  const [created] = await env.DB.batch([
    env.DB.prepare("INSERT INTO deadlines (title, category, due_on, owner_email, notes, created_by, department) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) RETURNING *").bind(
      values.title,
      values.category,
      values.due_on,
      values.owner_email,
      values.notes,
      data.member.email,
      values.department,
    ),
    audit(env.DB, data.member.email, "create", "deadline", null, values),
  ]);
  return json({ deadline: created.results[0] }, 201);
});

