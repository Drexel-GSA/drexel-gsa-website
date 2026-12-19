// Local-only handler smoke test with Node SQLite backing a small D1 adapter.
// Does not exercise Cloudflare HTTP middleware order or remote bindings.
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON");
for (const name of readdirSync(new URL("../server/migrations/", import.meta.url)).filter(n => n.endsWith(".sql")).sort()) {
  db.exec(readFileSync(new URL("../server/migrations/" + name, import.meta.url), "utf8"));
}
db.exec("INSERT INTO members (email,name,role,department) VALUES ('test@example.invalid','Test admin','admin','Executive')");
const member = db.prepare("SELECT * FROM members").get();
const D1 = {
  prepare(sql) {
    const statement = db.prepare(sql);
    let values = [];
    return {
      bind(...v) { values = v; return this; },
      async first() { return statement.get(...values) ?? null; },
      async all() { return { results: statement.all(...values), success: true, meta: {} }; },
      async run() { const r = statement.run(...values); return { results: [], success: true, meta: {changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)} }; }
    };
  },
  async batch(statements) { const out = []; for (const s of statements) out.push(await s.all()); return out; }
};
const root = "../functions/api/portal/advanced/";
const routes = ["advisors/index","office/index","tools/index","training/index","checklists/index","deadlines/index","calendar/levels","calendar/notion","finance/index","library/index","motions/index","members/index","members/invites","me","awards/index"];
for (const route of routes) {
  const mod = await import(root + route + ".ts");
  const request = new Request("http://localhost/api/portal/advanced/" + route.replace(/\/index$/, ""));
  const res = await mod.onRequestGet({ request, env:{DB:D1}, data:{member,identity:{email:member.email,via:"dev"}}, params:{}, next:async()=>new Response() });
  const body = await res.text();
  assert.equal(res.status,200,route + ": " + body);
  console.log("PASS",route);
}
const {onRequest:parent}=await import("../functions/api/portal/_middleware.ts");
const {onRequest:advanced}=await import("../functions/api/portal/advanced/_middleware.ts");
const {onRequestPatch:patch}=await import("../functions/api/portal/access-control/index.ts");
const {onRequestGet:me}=await import("../functions/api/portal/me.ts");
db.exec("INSERT INTO members(email,name,role,department) VALUES('officer@drexel.edu','Test officer','officer','Finance'),('admin@drexel.edu','Regular admin','admin','Finance')");
const env={DB:D1,DEV_AUTH_EMAIL:"test@example.invalid",BOOTSTRAP_ADMINS:"test@example.invalid",ADVANCED_PORTAL_ENABLED:"false"};
const call=async(path,email,handler,body)=>{
  const request=new Request("http://localhost/api/portal/"+path,{method:body?"PATCH":"GET",headers:{"x-dev-email":email,...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
  const data={};const ctx={request,env,data,params:{},next:async()=>handler({...ctx})};
  if(path.startsWith("advanced/"))ctx.next=()=>advanced({...ctx,next:()=>handler({...ctx})});
  return parent(ctx);
};
const officer=db.prepare("SELECT id FROM members WHERE email='officer@drexel.edu'").get();
const regular=db.prepare("SELECT id FROM members WHERE email='admin@drexel.edu'").get();
const handler=async()=>new Response("reached");
assert.equal((await call("access-control","officer@drexel.edu",patch,{kind:"feature",feature:"ADVANCED_PORTAL_ENABLED",enabled:true})).status,403);
assert.equal((await call("access-control","admin@drexel.edu",patch,{kind:"feature",feature:"ADVANCED_PORTAL_ENABLED",enabled:true})).status,403);
assert.equal((await call("access-control","test@example.invalid",patch,{kind:"feature",feature:"ADVANCED_PORTAL_ENABLED",enabled:true})).status,200);
assert.equal(await (await call("advanced/finance","admin@drexel.edu",handler)).text(),"reached");
assert.equal((await call("access-control","test@example.invalid",patch,{kind:"page",member_id:regular.id,page:"advanced-finance",enabled:false})).status,200);
assert.equal((await call("advanced/finance","admin@drexel.edu",handler)).status,403);
assert.equal((await call("access-control","admin@drexel.edu",patch,{kind:"page",member_id:officer.id,page:"finance",enabled:false})).status,200);
assert.equal((await call("finance","officer@drexel.edu",handler)).status,403);
assert.equal((await call("finance/budget","officer@drexel.edu",handler,{allocated:1})).status,403);
assert.equal((await (await call("me","officer@drexel.edu",me)).json()).access.pages.includes("finance"),false);
assert.equal((await call("calendar","officer@drexel.edu",handler)).status,200);
assert.equal((await call("advanced/applications","test@example.invalid",handler)).status,403);
console.log("PASS authenticated middleware: global flag, nested access, read/write denial, /me visibility, privacy policy");
db.close();
