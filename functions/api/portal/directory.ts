import { json, portal } from "../../../server/http.ts";
export const onRequestGet = portal(async ({env})=>{
  const rows=await env.DB.prepare("SELECT id,name,department,title,active FROM members WHERE active=1 ORDER BY name").all();
  return json({members:rows.results});
});
