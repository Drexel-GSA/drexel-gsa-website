import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { trainingStatus } from "../../../../server/training.ts";
import type { Member } from "../../../../server/types.ts";
import { email, oneOf, str } from "../../../../server/validate.ts";

/** GET /api/portal/members: the board roster (active first), with the profile fields the whole board can see. */
export const onRequestGet = portal(async ({ env }) => {
  const { results } = await env.DB.prepare(
    "SELECT m.id, m.email, m.name, m.role, m.department, m.title, m.active, m.offboarded_at, p.college, p.level, p.graduation, p.fun_fact, " +
      "(SELECT version FROM member_files f WHERE f.member_id = m.id AND f.kind = 'photo') AS photo, " +
      "(SELECT version FROM member_files f WHERE f.member_id = m.id AND f.kind = 'fun') AS fun " +
      "FROM members m LEFT JOIN member_profiles p ON p.member_id = m.id ORDER BY m.active DESC, m.department, m.name",
  ).all<Member>();
  const trained = await trainingStatus(env.DB);
  // Whether the person has finished the required training that applies to them (null when none does): the seal on their face.
  return json({ members: results.map((m) => ({ ...m, trained: m.active ? trained(m) : null })) });
});

/** POST /api/portal/members (admin): add someone to the roster so they can sign in. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const body = await readJson(request);
  const values = {
    email: email(body, "email", true)!,
    name: str(body, "name", { max: 100, required: true })!,
    role: oneOf(body, "role", ["admin", "officer"] as const) ?? "officer",
    department: str(body, "department", { max: 100 }),
    title: str(body, "title", { max: 100 }),
  };
  const existing = await env.DB.prepare("SELECT id FROM members WHERE email = ?1").bind(values.email).first();
  if (existing) throw new HttpError(409, `${values.email} is already on the roster.`);
  const [created] = await env.DB.batch([
    env.DB.prepare("INSERT INTO members (email, name, role, department, title) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING *").bind(
      values.email,
      values.name,
      values.role,
      values.department,
      values.title,
    ),
    audit(env.DB, data.member.email, "create", "member", null, values),
  ]);
  return json({ member: created.results[0] }, 201);
});
