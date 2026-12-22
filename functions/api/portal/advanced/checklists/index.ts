import { HttpError, json, portal } from "../../../../../server/advanced/http.ts";
import { loadChecklists, loadSteps } from "../../../../../server/advanced/checklists.ts";

/**
 * GET /api/portal/checklists: admins get everyone's joining or leaving checklist and the steps to edit;
 * everyone else gets only their own. ?member_id= narrows it to one person.
 */
export const onRequestGet = portal(async ({ env, request, data }) => {
  const admin = data.member.role === "admin";
  const asked = new URL(request.url).searchParams.get("member_id");
  if (asked && !/^\d+$/.test(asked)) throw new HttpError(400, "member_id must be a number.");
  if (!admin && asked && Number(asked) !== data.member.id) throw new HttpError(403, "You can only see your own checklist.");
  const requestedKind = new URL(request.url).searchParams.get("kind");
  if (requestedKind !== null && requestedKind !== "joining" && requestedKind !== "leaving") throw new HttpError(400, "Invalid checklist kind.");
  if (requestedKind && !admin) throw new HttpError(403, "Only administrators can plan transitions.");
  const id = admin ? (asked ? Number(asked) : undefined) : data.member.id;
  const [people, steps] = await Promise.all([loadChecklists(env.DB, id, requestedKind ?? undefined), admin ? loadSteps(env.DB) : null]);
  return json({ people, steps });
});
