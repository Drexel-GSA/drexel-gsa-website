import { audit } from "../../../../../../../server/advanced/guard.ts";
import { budgetFor, financeLevel } from "../../../../../../../server/advanced/finance.ts";
import { HttpError, idParam, json, portal } from "../../../../../../../server/advanced/http.ts";
import { sniff } from "../../../../../../../server/advanced/profile.ts";
import type { SpendRow } from "../../../../../../../server/advanced/finance-forms.ts";

const MAX = 5 * 1024 * 1024;

async function spendOf(ctx: Parameters<Parameters<typeof portal>[0]>[0], need: "see" | "record") {
  const level = await financeLevel(ctx.env.DB, ctx.data.member, need);
  const s = await ctx.env.DB.prepare("SELECT * FROM fin_spend WHERE id = ?1").bind(idParam(ctx)).first<SpendRow & { receipt_name: string | null; receipt_type: string | null }>();
  if (!s) throw new HttpError(404, "That spending entry doesn't exist.");
  await budgetFor(ctx.env.DB, s.budget_id, ctx.data.member, level, need);
  return s;
}

/** GET: the receipt, for anyone who can see the budget. */
export const onRequestGet = portal(async (ctx) => {
  const s = await spendOf(ctx, "see");
  if (!s.receipt_key || !ctx.env.TRAINING) throw new HttpError(404, "There's no receipt for this.");
  const obj = await ctx.env.TRAINING.get(s.receipt_key);
  if (!obj) throw new HttpError(404, "The receipt file is missing.");
  const inline = s.receipt_type === "application/pdf" || s.receipt_type?.startsWith("image/");
  return new Response(obj.body, {
    headers: {
      "content-type": s.receipt_type ?? "application/octet-stream",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(s.receipt_name ?? "receipt")}`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self'; object-src 'self'; style-src 'unsafe-inline'",
      "cache-control": "private, no-store",
    },
  });
});

/** PUT: the receipt as the raw body (PDF, JPG or PNG, up to 5 MB). Replaces any earlier one. */
export const onRequestPut = portal(async (ctx) => {
  const { env, request, data } = ctx;
  if (!env.TRAINING) throw new HttpError(409, "File storage isn't set up on this copy of the portal.");
  const s = await spendOf(ctx, "record");
  if (Number(request.headers.get("content-length") ?? 0) > MAX) throw new HttpError(413, "Receipts must be under 5 MB.");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX) throw new HttpError(413, "Receipts must be under 5 MB.");
  const type = sniff(bytes);
  if (!type) throw new HttpError(415, "Receipts must be a PDF, JPG or PNG.");
  let name = "receipt";
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, "").slice(0, 120) || name;
  } catch {
    // keep the default name
  }
  const key = `finance/receipts/${crypto.randomUUID()}`;
  await env.TRAINING.put(key, bytes, { httpMetadata: { contentType: type } });
  await env.DB.batch([
    env.DB.prepare("UPDATE fin_spend SET receipt_key = ?2, receipt_name = ?3, receipt_type = ?4, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?1").bind(s.id, key, name, type),
    audit(env.DB, data.member.email, "receipt", "fin_spend", s.id),
  ]);
  if (s.receipt_key) await env.TRAINING.delete(s.receipt_key);
  return json({ ok: true, name });
});
