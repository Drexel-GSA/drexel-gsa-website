/** A sponsored organization's yearly allocation fields, read from a request body. */
import { moneyField } from "./finance.ts";
import { HttpError } from "./http.ts";
import { int, str } from "./validate.ts";

export function orgYearFields(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  if ("tier" in body) out.tier = int(body, "tier", { min: 1, max: 5 });
  if ("requested" in body) out.requested_cents = moneyField(body, "requested");
  if ("cut_pct" in body) {
    const v = body.cut_pct === "" || body.cut_pct == null ? null : Number(body.cut_pct);
    if (v !== null && (!Number.isFinite(v) || v < 0 || v > 100)) throw new HttpError(400, "The cut must be a percentage from 0 to 100.");
    out.cut_pct = v;
  }
  if ("other_cut" in body) out.other_cut_cents = moneyField(body, "other_cut");
  if ("cut_reason" in body) out.cut_reason = str(body, "cut_reason", { max: 1000 });
  if ("final" in body) out.final_cents = moneyField(body, "final");
  if ("raised" in body) out.raised_cents = moneyField(body, "raised");
  if ("spent" in body) out.spent_cents = moneyField(body, "spent");
  if ("reviewer" in body) out.reviewer = str(body, "reviewer", { max: 100 });
  if ("notes" in body) out.notes = str(body, "notes", { max: 1000 });
  return out;
}
