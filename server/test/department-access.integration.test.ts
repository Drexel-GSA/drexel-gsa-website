/** Runs real Pages middleware + access administration and feature handlers against migrated SQLite.
 * No external API, production DB, credentials, or network.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import type { D1Database, D1PreparedStatement, D1Result, Env, PortalContext, PortalData } from "../types.ts";
import { onRequest as gate } from "../../functions/api/portal/_middleware.ts";
import { onRequestGet as getPolicy, onRequestPatch as patchPolicy } from "../../functions/api/portal/access-control/policy.ts";
import { onRequestPatch as patchPage } from "../../functions/api/portal/access-control/index.ts";
import { onRequestPatch as patchRequest } from "../../functions/api/portal/requests/[id].ts";
import { onRequestPatch as patchMember } from "../../functions/api/portal/members/[id].ts";
import { onRequestGet as getReports, onRequestPost as postReport } from "../../functions/api/portal/reports/index.ts";
import { loadAccess } from "../portal-permissions.ts";

const root = "root@drexel.edu";
const vp = "vp@drexel.edu";
const chair = "chair@drexel.edu";
const other = "other@drexel.edu";
const peer = "peer@drexel.edu";
const inactive = "inactive@drexel.edu";

function fixture() {
  const sqlite = new DatabaseSync(":memory:");
  const migrations = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(migrations).filter(f => f.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(new URL(file, migrations), "utf8"));
  }
  const rows = [
    [1,root,"admin",null,"President",1],
    [2,vp,"admin","Communications","VP of Communications",1],
    [3,chair,"officer","Communications","Communications Chair",1],
    [4,other,"officer","Finance","Finance Chair",1],
    [5,peer,"admin","Communications","Communications Vice President",1],
    [6,inactive,"officer","Communications","Committee Member",0],
  ] as const;
  for (const [id,email,role,department,title,active] of rows) {
    sqlite.prepare("INSERT INTO members(id,email,name,role,department,title,active) VALUES(?,?,?,?,?,?,?)").run(id,email,email,role,department,title,active);
  }
  const db = {
    prepare(sql:string) {
      const stmt = (args:SQLInputValue[] = []):D1PreparedStatement => ({
        bind: (...values:unknown[]) => stmt(values as SQLInputValue[]),
        first: async <T>() => (sqlite.prepare(sql).get(...args) ?? null) as T|null,
        all: async <T>() => {
          const results = sqlite.prepare(sql).all(...args) as T[];
          const m = sqlite.prepare("SELECT changes() changes,last_insert_rowid() last_row_id").get() as {changes:number;last_row_id:number};
          return {results, meta:m, success:true};
        },
        run: async () => {
          const m = sqlite.prepare(sql).run(...args);
          return {success:true,results:[],meta:{changes:Number(m.changes),last_row_id:Number(m.lastInsertRowid)}};
        },
      });
      return stmt();
    },
    batch: async (stmts:D1PreparedStatement[]) => {
      sqlite.exec("BEGIN");
      try {
        const out:D1Result[] = [];
        for (const stmt of stmts) out.push(await stmt.all());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) { sqlite.exec("ROLLBACK"); throw err; }
    }
  } satisfies D1Database;
  const env:Env & {DB:D1Database} = {DB:db,BOOTSTRAP_ADMINS:root,DEV_AUTH_EMAIL:root};
  type Handler = (ctx:PortalContext)=>Promise<Response>;
  async function request(email:string, method:string, path:string, body?:unknown, handler?:Handler, params:Record<string,string> = {}) {
    const req = new Request("http://localhost" + path,{
      method,
      headers:{"x-dev-email":email,...(body!==undefined?{"content-type":"application/json"}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})
    });
    const ctx = {env, request:req, params, data:{} as Partial<PortalData>, next:async()=> handler ? handler(ctx as PortalContext) : new Response("passed")};
    return gate(ctx);
  }
  const policy = (actor:string, body:unknown) => request(actor,"PATCH","/api/portal/access-control/policy",body,patchPolicy);
  async function mustPolicy(body:unknown) {
    const r = await policy(root,body);
    assert.equal(r.status,200,await r.text());
  }
  async function rule(member_id:number,page:string,actions:string[],scope:"none"|"own"|"department"|"all" = "all",expires_at?:string) {
    await mustPolicy({kind:"rule",subject_type:"member",subject_key:String(member_id),page,actions,scope,...(expires_at ? {expires_at} : {})});
  }
  const access = async (email:string) => loadAccess(env,(await env.DB.prepare("SELECT * FROM members WHERE email=?1").bind(email).first()) as PortalData["member"]);
  return {sqlite, request, policy, mustPolicy, rule, access};
}

test("upgrade keeps legacy page denials, keeps policy off by default, and protects bootstrap mode control",async()=>{
  const f = fixture();
  try {
    await f.sqlite.prepare("INSERT INTO portal_page_permissions(member_id,page,allowed) VALUES(3,'finance',0)").run();
    const legacy = await f.access(chair);
    assert.equal(legacy.policyEnabled,false);
    assert.ok(legacy.pages.includes("calendar"));
    assert.ok(!legacy.pages.includes("finance"));
    assert.equal((await f.policy(vp,{kind:"enabled",enabled:true})).status,403);
    assert.equal((await f.request(chair,"GET","/api/portal/access-control/policy",undefined,getPolicy)).status,403);
    assert.equal((await f.request(inactive,"GET","/api/portal/me")).status,403);
    await f.mustPolicy({kind:"enabled",enabled:true});
    const live = await f.access(chair);
    assert.equal(live.policyEnabled,true);
    assert.equal((await f.request(chair,"GET","/api/portal/unmapped-feature")).status,403);
    assert.equal((await f.request(root,"GET","/api/portal/access-control/policy",undefined,getPolicy)).status,200);
    assert.equal((await f.policy(root,{kind:"position",member_id:1,position:"chair"})).status,403);
    assert.equal((await f.request(root,"PATCH","/api/portal/access-control",{kind:"page",member_id:1,page:"access-control",enabled:false},patchPage)).status,403);
    await f.mustPolicy({kind:"enabled",enabled:false});
    assert.equal((await f.access(chair)).policyEnabled,false);
    assert.ok(!(await f.access(chair)).pages.includes("finance"));
  } finally { f.sqlite.close(); }
});

test("a member exception does not circumvent an older page denial or legacy officer restrictions",async()=>{
  const f=fixture();
  try {
    f.sqlite.prepare("INSERT INTO portal_page_permissions(member_id,page,allowed) VALUES(3,'finance',0)").run();
    await f.mustPolicy({kind:"enabled",enabled:true});
    const result = await f.policy(root,{kind:"rule",subject_type:"member",subject_key:"3",page:"finance",actions:["view","approve"],scope:"all"});
    // Either reject the ineffective grant at configuration time, or let it be staged under the older denial.
    assert.ok([200,400,403].includes(result.status),await result.text());
    assert.equal((await f.request(chair,"GET","/api/portal/finance")).status,403);
    const advanced = await f.policy(root,{kind:"rule",subject_type:"member",subject_key:"3",page:"advanced",actions:["view","manage"],scope:"all"});
    assert.ok([200,400,403].includes(advanced.status),await advanced.text());
    assert.equal((await f.request(chair,"GET","/api/portal/advanced/status")).status,403);
  } finally { f.sqlite.close(); }
});

test("position and role policy are root-only; delegated writes cannot target peer/admin or raise authority",async()=>{
  const f=fixture();
  try {
    await f.mustPolicy({kind:"enabled",enabled:true});
    await f.rule(2,"access-control",["view","manage"]);
    await f.rule(2,"calendar",["view","edit"],"department");
    assert.equal((await f.policy(vp,{kind:"position",member_id:3,position:"president"})).status,403);
    assert.equal((await f.policy(vp,{kind:"rule",subject_type:"role",subject_key:"chair",page:"calendar",actions:["view"],scope:"all"})).status,403);
    for (const target of [1,2,4,5,6]) {
      const r = await f.policy(vp,{kind:"rule",subject_type:"member",subject_key:String(target),page:"calendar",actions:["view"],scope:"all"});
      assert.ok([403,404].includes(r.status),`target ${target}: ${await r.text()}`);
    }
    const widened = await f.policy(vp,{kind:"rule",subject_type:"member",subject_key:"3",page:"calendar",actions:["view","approve"],scope:"all"});
    assert.equal(widened.status,403);
  } finally { f.sqlite.close(); }
});

test("the approve action is enforced for decisions even if a user may view/edit requests",async()=>{
  const f=fixture();
  try {
    f.sqlite.prepare("INSERT INTO requests(id,kind,details,owner_email) VALUES(1,'cosponsor','Test only',?)").run(chair);
    await f.mustPolicy({kind:"enabled",enabled:true});
    await f.rule(3,"requests",["view","edit"]);
    let res = await f.request(chair,"PATCH","/api/portal/requests/1",{status:"approved",decision_note:"synthetic decision"},patchRequest,{id:"1"});
    assert.equal(res.status,403,await res.text());
    assert.equal(f.sqlite.prepare("SELECT status FROM requests WHERE id=1").get()?.status,"new");
    res = await f.request(chair,"PATCH","/api/portal/requests/1",{funding_approved:100},patchRequest,{id:"1"});
    assert.equal(res.status,403,await res.text());
    await f.rule(3,"requests",["view","edit","approve"]);
    res = await f.request(chair,"PATCH","/api/portal/requests/1",{status:"approved",decision_note:"synthetic decision"},patchRequest,{id:"1"});
    assert.equal(res.status,200,await res.text());
    assert.equal(f.sqlite.prepare("SELECT status FROM requests WHERE id=1").get()?.status,"approved");
  } finally { f.sqlite.close(); }
});

test("department-scoped report list never exposes other departments; write cannot cross department",async()=>{
  const f=fixture();
  try {
    for(const [department,email] of [["Communications",chair],["Finance",other]]) {
      f.sqlite.prepare("INSERT INTO reports(department,period,summary,submitted_by) VALUES(?,'2026-12','Sample private report',?)").run(department,email);
    }
    await f.mustPolicy({kind:"enabled",enabled:true});
    await f.rule(2,"reports",["view","create","edit"],"department");
    const r=await f.request(vp,"GET","/api/portal/reports?period=2026-12",undefined,getReports);
    assert.equal(r.status,200,await r.clone().text());
    const data=await r.json();
    assert.deepEqual(data.reports.map((r:{department:string})=>r.department),["Communications"]);
    const denied=await f.request(vp,"POST","/api/portal/reports",{department:"Finance",period:"2026-12",summary:"Unauthorized update"},postReport);
    assert.equal(denied.status,403,await denied.text());
    const allowed=await f.request(vp,"POST","/api/portal/reports",{department:"Communications",period:"2026-12",summary:"Updated own department"},postReport);
    assert.equal(allowed.status,200,await allowed.text());
    assert.equal(f.sqlite.prepare("SELECT summary FROM reports WHERE department='Finance'").get()?.summary,"Sample private report");
  } finally { f.sqlite.close(); }
});

test("non-bootstrap roster admin cannot use a title or department update to bypass managed position policy",async()=>{
  const f=fixture();
  try {
    await f.mustPolicy({kind:"enabled",enabled:true});
    await f.rule(2,"team",["view","create","edit","manage"]);
    const r=await f.request(vp,"PATCH","/api/portal/members/3",{title:"President",department:"Finance"},patchMember,{id:"3"});
    assert.equal(r.status,403,await r.text());
    assert.equal(f.sqlite.prepare("SELECT title FROM members WHERE id=3").get()?.title,"Communications Chair");
  } finally { f.sqlite.close(); }
});

test("department role grants override role defaults; temporary member rule expires and is audited",async()=>{
  const f=fixture();
  try {
    await f.mustPolicy({kind:"rule",subject_type:"role",subject_key:"chair",page:"calendar",actions:["view"],scope:"all"});
    await f.mustPolicy({kind:"rule",subject_type:"department",subject_key:"communications|chair",page:"calendar",actions:[],scope:"none"});
    await f.mustPolicy({kind:"enabled",enabled:true});
    assert.ok(!(await f.access(chair)).pages.includes("calendar"));
    assert.ok((await f.access(other)).pages.includes("calendar"));
    await f.rule(3,"calendar",["view"],"all",new Date(Date.now()+86400000).toISOString());
    assert.ok((await f.access(chair)).pages.includes("calendar"));
    f.sqlite.prepare("UPDATE portal_policy_rules SET expires_at='2000-01-01T00:00:00.000Z' WHERE subject_type='member' AND subject_key='3' AND page='calendar'").run();
    assert.ok(!(await f.access(chair)).pages.includes("calendar"));
    assert.equal((await f.request(chair,"GET","/api/portal/calendar")).status,403);
    const result=await f.request(root,"GET","/api/portal/access-control/policy",undefined,getPolicy);
    assert.equal(result.status,200,await result.clone().text());
    const data=await result.json();
    assert.ok(Array.isArray(data.audit) && data.audit.length>=4, "policy mutations must be audited");
  } finally { f.sqlite.close(); }
});

test("delegated admin cannot use a legacy page toggle or override removal to restore authority they lack",async()=>{
  const f=fixture();
  try {
    f.sqlite.prepare("INSERT INTO portal_page_permissions(member_id,page,allowed) VALUES(3,'calendar',0)").run();
    await f.mustPolicy({kind:"rule",subject_type:"role",subject_key:"chair",page:"calendar",actions:["view","approve"],scope:"all"});
    await f.mustPolicy({kind:"enabled",enabled:true});
    await f.rule(2,"access-control",["view","manage"]);
    await f.rule(2,"calendar",["view","edit"],"department");
    const enable=await f.request(vp,"PATCH","/api/portal/access-control",{kind:"page",member_id:3,page:"calendar",enabled:true},patchPage);
    assert.equal(enable.status,403,await enable.text());
    await f.mustPolicy({kind:"rule",subject_type:"member",subject_key:"3",page:"calendar",actions:["view"],scope:"department"});
    const removed=await f.policy(vp,{kind:"remove_rule",subject_type:"member",subject_key:"3",page:"calendar"});
    assert.equal(removed.status,403,await removed.text());
  } finally { f.sqlite.close(); }
});
