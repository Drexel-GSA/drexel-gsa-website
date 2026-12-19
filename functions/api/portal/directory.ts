import { pageScope, scopeMatches } from "../../../server/action-guard.ts";
import { json, portal } from "../../../server/http.ts";
export const onRequestGet = portal(async ({env,data})=>{
  const rows=await env.DB.prepare("SELECT id,name,department,title,active FROM members WHERE active=1 ORDER BY name").all();
  return json({members:rows.results.filter(m=>["departments","calendar","manage"].some(p=>scopeMatches(data,pageScope(data,p as "departments"|"calendar"|"manage"),{department:m.department,memberId:m.id as number})))});
});
