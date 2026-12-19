import { audit } from "../../../../../server/advanced/guard.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { date, oneOf, str } from "../../../../../server/advanced/validate.ts";
import { canMove, KINDS, STATUS_LABEL, STATUSES, termEnd, type Status } from "../../../../../web/components/portal-advanced/office-rules.ts";

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
const CLOSED: readonly Status[] = ["removed", "declined", "withdrawn"];

/**
 * PATCH /api/portal/office/:id { status?, kind?, key_number?, review_on?, notes? }
 * Admins move a record along (requested → has access → being removed → removed) and correct its details.
 * The person who asked may withdraw their own request while it is waiting.
 */
export const onRequestPatch = portal(async (ctx) => {
  const { env, request, data } = ctx;
  const id = idParam(ctx);
  const body = await readJson(request);
  const row = await env.DB.prepare("SELECT * FROM office_access WHERE id = ?1").bind(id).first<{ member_id: number; status: Status; review_on: string | null }>();
  if (!row) throw new HttpError(404, "Not found.");
  const admin = data.member.role === "admin";
  const to = oneOf(body, "status", STATUSES);

  if (!admin) {
    if (row.member_id !== data.member.id || to !== "withdrawn" || Object.keys(body).some((k) => k !== "status")) {
      throw new HttpError(403, "Only portal admins can change office access.");
    }
  }
  if (to && to !== row.status && !canMove(row.status, to)) {
    throw new HttpError(409, `This is marked “${STATUS_LABEL[row.status]}” and can't become “${STATUS_LABEL[to]}”.`);
  }
  if (!to && CLOSED.includes(row.status)) throw new HttpError(409, "This record is closed. Start a new request instead.");

  const status = to ?? row.status;
  const sets: string[] = [];
  const binds: unknown[] = [];
  const set = (col: string, value: unknown) => {
    binds.push(value);
    sets.push(`${col} = ?${binds.length}`);
  };
  const changes: Record<string, unknown> = {};
  if (to && to !== row.status) {
    set("status", to);
    changes.status = to;
    if (to === "active" && row.status === "requested") {
      sets.push("granted_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')");
      set("granted_by", data.member.email);
      if (!("review_on" in body) && !row.review_on) set("review_on", termEnd(today()));
    }
    if (CLOSED.includes(to)) {
      sets.push("closed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')");
      set("closed_by", data.member.email);
    }
  }
  if (admin) {
    if ("kind" in body) set("kind", (changes.kind = oneOf(body, "kind", KINDS, true)));
    if ("key_number" in body) set("key_number", (changes.key_number = str(body, "key_number", { max: 40 })));
    if ("review_on" in body) set("review_on", (changes.review_on = date(body, "review_on")));
    if ("notes" in body) set("notes", (changes.notes = str(body, "notes", { max: 500 })));
  }
  if (!sets.length) throw new HttpError(400, "Nothing to change.");
  if (status === "active" && "review_on" in changes && !changes.review_on) throw new HttpError(400, "Access that someone holds needs a review date.");

  binds.push(id);
  await env.DB.batch([
    env.DB.prepare(`UPDATE office_access SET ${sets.join(", ")}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?${binds.length}`).bind(...binds),
    audit(env.DB, data.member.email, to && to !== row.status ? to : "edit", "office_access", id, changes),
  ]);
  return json({ ok: true });
});
