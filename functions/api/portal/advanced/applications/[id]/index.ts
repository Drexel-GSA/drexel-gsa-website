import { audit } from "../../../../../../server/advanced/guard.ts";
import { HttpError, idParam, json, portal, readJson, requireAdmin } from "../../../../../../server/advanced/http.ts";
import { APP_COLUMNS } from "../../../../../../server/advanced/applications.ts";
import { str } from "../../../../../../server/advanced/validate.ts";
import { DECIDED, MANUAL_STATUSES, readScores, type AppStatus } from "../../../../../../web/components/portal-advanced/apply-rules.ts";

/** PATCH (admin) { status?, interview_at?, interviewers?, scores?, notes? }: moves an application along and records the interview. */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  requireAdmin(data.member);
  const id = idParam(ctx);
  const app = await env.DB.prepare("SELECT id, status, purged_at FROM applications WHERE id = ?1").bind(id).first<{ id: number; status: AppStatus; purged_at: string | null }>();
  if (!app) throw new HttpError(404, "That application doesn't exist.");
  const body = await readJson(request);
  const sets: string[] = [];
  const binds: unknown[] = [id];
  const set = (col: string, v: unknown) => {
    binds.push(v);
    sets.push(`${col} = ?${binds.length}`);
  };
  if (body.status !== undefined) {
    if (!MANUAL_STATUSES.includes(body.status as AppStatus)) throw new HttpError(400, "That stage is set by a vote, not by hand.");
    if (app.status === "nominated") throw new HttpError(409, "This application is being voted on. Withdraw the motion first.");
    if (app.status === "accepted") throw new HttpError(409, "This person has already joined the board.");
    set("status", body.status);
    set("decided_at", DECIDED.includes(body.status as AppStatus) ? new Date().toISOString().replace(/\.\d{3}Z$/, "Z") : null);
  }
  if (app.purged_at && Object.keys(body).some((k) => k !== "status")) throw new HttpError(409, "This application's details were deleted after the decision.");
  if (body.interview_at !== undefined) set("interview_at", str(body, "interview_at", { max: 40 }));
  if (body.interviewers !== undefined) set("interviewers", str(body, "interviewers", { max: 300 }));
  if (body.notes !== undefined) set("notes", str(body, "notes", { max: 5000 }));
  if (body.scores !== undefined) set("scores", JSON.stringify(readScores(body.scores)));
  if (!sets.length) throw new HttpError(400, "Nothing to change.");
  sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')");
  const [updated] = await env.DB.batch([
    env.DB.prepare(`UPDATE applications SET ${sets.join(", ")} WHERE id = ?1 RETURNING ${APP_COLUMNS}`).bind(...binds),
    audit(env.DB, data.member.email, "update", "application", id, { fields: Object.keys(body) }),
  ]);
  return json({ application: updated.results[0] });
});
