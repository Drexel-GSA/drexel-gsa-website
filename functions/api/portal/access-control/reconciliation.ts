import { HttpError,json,portal,readJson } from "../../../../server/http.ts";
import { superAdmin } from "../../../../server/portal-permissions.ts";
import { reconciliationReport,recordReconciliation } from "../../../../server/workflow-reconciliation.ts";
const category=(x:unknown)=>{if(x!=="training"&&x!=="finance")throw new HttpError(400,"Choose training or finance.");return x;};
export const onRequestGet=portal(async ({env,data,request})=>{
  if(!superAdmin(env,data.member))throw new HttpError(403,"Only the protected super admin can review cross-system mappings.");
  return json(await reconciliationReport(env.DB,category(new URL(request.url).searchParams.get("kind"))));
});
export const onRequestPost=portal(async ({env,data,request})=>{
  if(!superAdmin(env,data.member))throw new HttpError(403,"Only the protected super admin can review cross-system mappings.");
  const b=await readJson(request,1200);
  if(b.confirmed!==true||typeof b.rationale!=="string"||b.rationale.trim().length<10||b.rationale.length>300)throw new HttpError(400,"Record a review rationale (10–300 characters) and confirm.");
  if(typeof b.legacyId!=="number"||typeof b.advancedId!=="number"||!Number.isSafeInteger(b.legacyId)||!Number.isSafeInteger(b.advancedId)||b.legacyId<1||b.advancedId<1)throw new HttpError(400,"Choose both records.");
  return json(await recordReconciliation(env.DB,category(b.kind),b.legacyId,b.advancedId,b.rationale.trim(),data.member.email));
});
