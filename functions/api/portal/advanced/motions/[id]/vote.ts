import { HttpError, idParam, json, portal, readJson } from "../../../../../../server/advanced/http.ts";
import { castVote, motionById, present, settle } from "../../../../../../server/advanced/votes.ts";
import { isChoice } from "../../../../../../web/components/portal-advanced/vote-rules.ts";

/** POST /api/portal/motions/:id/vote { choice: "yes" | "no" | "abstain" } */
export const onRequestPost = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const body = await readJson(request);
  if (!isChoice(body.choice)) throw new HttpError(400, "Vote yes, no or abstain.");
  await settle(env.DB);
  await castVote(env.DB, await motionById(env.DB, idParam(ctx)), data.member, body.choice);
  return json({ motion: await present(env.DB, await motionById(env.DB, idParam(ctx)), data.member, true) });
});
