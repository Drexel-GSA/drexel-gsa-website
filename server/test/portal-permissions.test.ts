import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { allowedPages, assertPageAccess, canDelegate, effectiveFlags, loadAccess, routePages, superAdmin } from "../portal-permissions.ts";
import { onRequestPatch } from "../../functions/api/portal/access-control/index.ts";
import type { D1Database, Env, Member, PortalContext } from "../types.ts";
const env={BOOTSTRAP_ADMINS:" ROOT@drexel.edu ",ADVANCED_PORTAL_ENABLED:"false"};
const m=(id:number,email:string,role:"admin"|"officer"):Member=>({id,email,role,active:1,name:email,department:null,title:null,created_at:"",updated_at:"",offboarded_at:null});
const root=m(1,"root@drexel.edu","admin"), admin=m(2,"admin@drexel.edu","admin"), officer=m(3,"officer@drexel.edu","officer");
test("verified bootstrap admin is protected, and role limits stay intact",()=>{
  assert.ok(superAdmin(env,root));assert.ok(!superAdmin(env,admin));
  assert.ok(allowedPages(env,root,[{member_id:1,page:"access-control",allowed:0}]).includes("access-control"));
  const officerPages=allowedPages(env,officer,[{member_id:3,page:"advanced",allowed:1}]);
  for (const p of ["advanced","advanced-finance","advanced-motions","advanced-calendar"]) assert.ok(officerPages.includes(p as never),p);
  for (const p of ["advanced-training","advanced-office","advanced-tools","advanced-invites","advanced-advisors","advanced-checklists","advanced-calendar-control","manage","access-control"]) assert.ok(!officerPages.includes(p as never),p);
});
test("page denial blocks reads and writes by route, including advanced children",()=>{
  const pages=allowedPages(env,admin,[{member_id:2,page:"finance",allowed:0},{member_id:2,page:"advanced",allowed:0}]);
  assert.throws(()=>assertPageAccess("/api/portal/finance/purchases/5",pages),/access/);
  assert.throws(()=>assertPageAccess("/api/portal/advanced/finance",pages),/access/);
  assert.throws(()=>assertPageAccess("/api/portal/new-unmapped-route",pages),/access/);
  assert.doesNotThrow(()=>assertPageAccess("/api/portal/me",pages));
  assert.deepEqual(routePages("/api/portal/advanced/members/invites"),["advanced-invites"]);
});
test("non-bootstrap admins cannot grant themselves, peers or pages they lack",()=>{
  const pages=allowedPages(env,admin,[{member_id:2,page:"finance",allowed:0}]);
  assert.ok(canDelegate(env,admin,pages,officer,"calendar"));
  assert.ok(!canDelegate(env,admin,pages,officer,"finance"));
  assert.ok(!canDelegate(env,admin,pages,admin,"calendar"));
  assert.ok(!canDelegate(env,admin,pages,root,"calendar"));
  assert.ok(canDelegate(env,root,[],admin,"finance"));
});
test("environment defaults and database overrides preserve hard privacy locks",()=>{
  const flags=effectiveFlags({...env,ADVANCED_RECEIPTS_ENABLED:"true"},[{feature:"ADVANCED_PORTAL_ENABLED",enabled:1},{feature:"ADVANCED_APPLICATIONS_ENABLED",enabled:1}]);
  assert.equal(flags.ADVANCED_PORTAL_ENABLED,true);assert.equal(flags.ADVANCED_RECEIPTS_ENABLED,false);assert.equal(flags.ADVANCED_APPLICATIONS_ENABLED,false);
});
test("real SQL migration, permission writes, audit and runtime reads",async()=>{
  const sqlite=new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../migrations/0001_init.sql",import.meta.url),"utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0018_portal_permissions.sql",import.meta.url),"utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0019_department_role_permissions.sql",import.meta.url),"utf8"));
  for(const member of [root,admin,officer]) sqlite.prepare("INSERT INTO members(id,email,name,role) VALUES(?,?,?,?)").run(member.id,member.email,member.name,member.role);
  type Stmt={run:()=>Promise<unknown>;all:()=>Promise<unknown>};
  const db={prepare(sql:string){
    const stmt=(args:unknown[]=[])=>({bind:(...v:unknown[])=>stmt(v),first:async()=>sqlite.prepare(sql).get(...args as [])??null,all:async()=>({results:sqlite.prepare(sql).all(...args as [])}),run:async()=>({meta:sqlite.prepare(sql).run(...args as []),results:[]})});
    return stmt();
  },batch:async(stmts:Stmt[])=>{sqlite.exec("BEGIN");try{const results=[];for(const stmt of stmts)results.push(await stmt.all());sqlite.exec("COMMIT");return results;}catch(e){sqlite.exec("ROLLBACK");throw e;}}} as unknown as D1Database;
  const e={...env,DB:db};
  const patch=async(actor:Member,body:unknown)=>onRequestPatch({env:e,data:{member:actor,identity:{email:actor.email,via:"dev"},access:await loadAccess(e,actor)},request:new Request("https://test.invalid/api/portal/access-control",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)}),params:{},next:async()=>new Response()} as PortalContext);
  assert.equal((await patch(admin,{kind:"feature",feature:"ADVANCED_PORTAL_ENABLED",enabled:true})).status,403);
  assert.equal((await patch(root,{kind:"feature",feature:"ADVANCED_PORTAL_ENABLED",enabled:true})).status,200);
  assert.equal((await loadAccess(e,admin)).flags.ADVANCED_PORTAL_ENABLED,true);
  assert.equal((await patch(root,{kind:"feature",feature:"ADVANCED_RECEIPTS_ENABLED",enabled:true})).status,403);
  assert.equal((await patch(admin,{kind:"page",member_id:3,page:"finance",enabled:false})).status,200);
  assert.ok(!(await loadAccess(e,officer)).pages.includes("finance"));
  assert.equal((await patch(admin,{kind:"page",member_id:2,page:"finance",enabled:true})).status,403);
  assert.equal((await patch(root,{kind:"page",member_id:2,page:"finance",enabled:false})).status,200);
  assert.equal((await patch(admin,{kind:"page",member_id:3,page:"finance",enabled:true})).status,403);
  assert.equal((await patch(root,{kind:"page",member_id:1,page:"access-control",enabled:false})).status,403);
  assert.equal((sqlite.prepare("SELECT count(*) n FROM audit_log").get() as {n:number}).n,3);
  sqlite.close();
});
test("advanced Notion route wrapper uses runtime flags even with a fresh Pages context",async()=>{
  const {portal}=await import("../advanced/http.ts");
  const handler=portal(async ctx=>Response.json({enabled:ctx.env.ADVANCED_NOTION_ENABLED,hasToken:!!ctx.env.NOTION_WRITE_TOKEN}));
  const ctx={env:{...env,NOTION_WRITE_TOKEN:"dummy"},data:{member:root,access:{flags:effectiveFlags(env,[{feature:"ADVANCED_NOTION_ENABLED",enabled:1}])}},request:new Request("https://test.invalid")} as unknown as PortalContext;
  assert.deepEqual(await (await handler(ctx)).json(),{enabled:"true",hasToken:true});
  ctx.data.access!.flags.ADVANCED_NOTION_ENABLED=false;
  assert.deepEqual(await (await handler(ctx)).json(),{enabled:"false",hasToken:false});
  assert.equal(ctx.env.NOTION_WRITE_TOKEN,"dummy");
});
