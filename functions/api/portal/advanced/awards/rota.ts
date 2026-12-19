import { audit } from "../../../../../server/advanced/guard.ts";
import { awardsAccess, need } from "../../../../../server/advanced/awards.ts";
import { HttpError, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { isProgram } from "../../../../../web/components/portal-advanced/award-rules.ts";

/** PUT (manage) { program, member_ids: [..] }: the reviewer rota, in order. New applications go to whoever has the fewest open reviews. */
export const onRequestPut = portal(async ({ env, data, request }) => {
  need((await awardsAccess(env.DB, data.member)).level, "manage");
  const body = await readJson(request);
  if (!isProgram(body.program)) throw new HttpError(400, "Unknown program.");
  const ids = Array.isArray(body.member_ids) ? body.member_ids.map(Number) : null;
  if (!ids || ids.some((n) => !Number.isInteger(n) || n < 1) || ids.length > 30 || new Set(ids).size !== ids.length) throw new HttpError(400, "Give the reviewers as a list of board members.");
  for (const id of ids) if (!(await env.DB.prepare("SELECT 1 FROM members WHERE id = ?1 AND active = 1").bind(id).first())) throw new HttpError(400, "Everyone on the rota must be on the board.");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM award_reviewers WHERE program = ?1").bind(body.program),
    ...ids.map((id: number, i: number) => env.DB.prepare("INSERT INTO award_reviewers (program, member_id, sort) VALUES (?1, ?2, ?3)").bind(body.program, id, i)),
    audit(env.DB, data.member.email, "rota", "award_program", null, { program: body.program, member_ids: ids }),
  ]);
  return json({ ok: true });
});
