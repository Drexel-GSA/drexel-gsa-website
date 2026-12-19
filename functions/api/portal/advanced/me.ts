import { toolLevel } from "../../../../server/advanced/finance.ts";
import { json, portal } from "../../../../server/advanced/http.ts";

/** GET /api/portal/me: the signed-in board member. */
export const onRequestGet = portal(async ({ env, data }) => {
  const { member, identity } = data;
  const photo = await env.DB.prepare("SELECT version FROM member_files WHERE member_id = ?1 AND kind = 'photo'").bind(member.id).first<{ version: string }>();
  const finance = await toolLevel(env.DB, member, "finance");
  return json({
    member: { id: member.id, email: member.email, name: member.name, role: member.role, department: member.department, title: member.title, photo: photo?.version ?? null, tools: { finance } },
    signedInVia: identity.via,
  });
});
