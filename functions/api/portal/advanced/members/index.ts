import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../../server/advanced/http.ts";
import { trainingStatus } from "../../../../../server/advanced/training.ts";
import type { Member } from "../../../../../server/advanced/types.ts";
import { email, oneOf, str } from "../../../../../server/advanced/validate.ts";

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

