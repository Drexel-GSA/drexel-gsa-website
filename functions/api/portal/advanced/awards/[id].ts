import { audit } from "../../../../../server/advanced/guard.ts";
import { awardsAccess, detailFields, need, reviewFields, syncSpend, yearSetting, type AwardRow } from "../../../../../server/advanced/awards.ts";
import { moneyField } from "../../../../../server/advanced/finance.ts";
import { HttpError, idParam, json, portal, readJson } from "../../../../../server/advanced/http.ts";
import { date, int } from "../../../../../server/advanced/validate.ts";
import { easternToday } from "../../../../../web/components/portal-advanced/api.ts";
import { isAwardStatus, programOf } from "../../../../../web/components/portal-advanced/award-rules.ts";
import { atLeast, fiscalLabel } from "../../../../../web/components/portal-advanced/finance-rules.ts";

/**
 * PATCH: the assigned reviewer records their review { scores, recommendation, recommended, review_note }. Academic
 * Affairs (record) also changes details, the reviewer, and the outcome { status, amount, decided_on }.
 */
export const onRequestPatch = portal(async (ctx) => {
  const { env, data, request } = ctx;
  const id = idParam(ctx);
  const a = await env.DB.prepare("SELECT * FROM awards WHERE id = ?1").bind(id).first<AwardRow>();
  if (!a) throw new HttpError(404, "That application isn't logged.");
  const { level } = await awardsAccess(env.DB, data.member);
  const record = atLeast(level, "record");
  const mine = a.reviewer_id === data.member.id;
  if (!record && !mine) throw new HttpError(403, "Only the assigned reviewer or Academic Affairs can change this.");
  const body = await readJson(request);
  const setting = await yearSetting(env.DB, a.program, a.year_label);
  const f: Record<string, unknown> = reviewFields(body, setting.cap_cents);
  if (Object.keys(f).length) {
    f.reviewed_at = new Date().toISOString();
    if (a.status === "review" && body.recommendation) f.status = "reviewed";
  }
  if (record) {
    Object.assign(f, detailFields(body, true));
    if ("received_on" in f) {
      if (!f.received_on) throw new HttpError(400, "When it arrived is required.");
      f.year_label = fiscalLabel(f.received_on as string);
    }
    if ("reviewer_id" in body) {
      const r = int(body, "reviewer_id", { min: 1, max: 1e9 });
      if (r && !(await env.DB.prepare("SELECT 1 FROM members WHERE id = ?1 AND active = 1").bind(r).first())) throw new HttpError(400, "That reviewer isn't on the board.");
      f.reviewer_id = r;
      f.assigned_at = r ? new Date().toISOString() : null;
    }
    if ("amount" in body) {
      const c = moneyField(body, "amount", { max: 100_000 });
      if (c !== null && setting.cap_cents && c > setting.cap_cents) throw new HttpError(400, `The most this program gives is $${(setting.cap_cents / 100).toLocaleString("en-US")}.`);
      f.amount_cents = c;
    }
    if ("decided_on" in body) f.decided_on = date(body, "decided_on");
    if ("status" in body) {
      if (!isAwardStatus(body.status)) throw new HttpError(400, "Unknown status.");
      f.status = body.status;
      if ((body.status === "awarded" || body.status === "denied") && !("decided_on" in body)) f.decided_on = easternToday();
    }
  } else {
    const other = Object.keys(body).filter((k) => !["scores", "recommendation", "recommended", "review_note"].includes(k));
    if (other.length) throw new HttpError(403, "As the reviewer you can record your review; Academic Affairs changes the rest.");
  }
  const status = (f.status as string | undefined) ?? a.status;
  const amount = "amount_cents" in f ? (f.amount_cents as number | null) : a.amount_cents;
  if (status === "awarded" && !amount) throw new HttpError(400, "Give the amount awarded.");
  const cols = Object.keys(f);
  if (!cols.length) throw new HttpError(400, "Nothing to change.");
  const row = await env.DB.prepare(`UPDATE awards SET ${cols.map((c, i) => `${c} = ?${i + 2}`).join(", ")}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1 RETURNING *`).bind(id, ...Object.values(f)).first<AwardRow>();
  const note = await syncSpend(env.DB, row!, data.member.email, programOf(row!.program).label);
  await audit(env.DB, data.member.email, typeof f.status === "string" && f.status !== a.status ? String(f.status) : "update", "award", id, { fields: cols }).run();
  return json({ award: await env.DB.prepare("SELECT * FROM awards WHERE id = ?1").bind(id).first(), note });
});

/** DELETE (Academic Affairs, manage): removes a logged application, and its spending if Finance hasn't paid it. */
export const onRequestDelete = portal(async (ctx) => {
  const { env, data } = ctx;
  const id = idParam(ctx);
  need((await awardsAccess(env.DB, data.member)).level, "manage");
  const a = await env.DB.prepare("SELECT * FROM awards WHERE id = ?1").bind(id).first<AwardRow>();
  if (!a) throw new HttpError(404, "That application isn't logged.");
  const note = await syncSpend(env.DB, { ...a, status: "withdrawn" }, data.member.email, programOf(a.program).label);
  if (note) throw new HttpError(409, note);
  await env.DB.batch([env.DB.prepare("DELETE FROM awards WHERE id = ?1").bind(id), audit(env.DB, data.member.email, "delete", "award", id, { program: a.program })]);
  return json({ ok: true });
});
