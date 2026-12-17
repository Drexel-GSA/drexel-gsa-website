import { json, portal } from "../../../server/http.ts";

/** GET /api/portal/me: the signed-in board member. */
export const onRequestGet = portal(async ({ data }) => {
  const { member, identity } = data;
  return json({
    member: { id: member.id, email: member.email, name: member.name, role: member.role, department: member.department, title: member.title },
    signedInVia: identity.via,
  });
});
