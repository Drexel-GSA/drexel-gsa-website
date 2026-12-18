/** GET /api/portal/site/types : every website section the portal edits, its fields, and what I may do there. */
import { json, portal } from "../../../../server/http.ts";
import { TYPES } from "../../../../server/content-types.ts";
import { mayPublish } from "../../../../server/site-store.ts";

export const onRequestGet = portal(async ({ env, data }) => {
  const m = data.member;
  const canEditSome = (edit: string) => edit === "officers" || edit === "owner" || (edit === "publishers" ? mayPublish(m, { publish: "publishers" } as never) : m.role === "admin");
  return json({
    projectId: env.SANITY_PROJECT_ID,
    dataset: env.SANITY_DATASET || "production",
    sections: TYPES.map((t) => ({ ...t, mayEdit: canEditSome(t.edit), mayPublish: mayPublish(m, t) })),
  });
});
