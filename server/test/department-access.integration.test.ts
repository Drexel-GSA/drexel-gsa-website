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
import { onRequestGet as getRolePreview } from "../../functions/api/portal/access-control/preview.ts";
import { onRequestPatch as patchPage } from "../../functions/api/portal/access-control/index.ts";
import { onRequestPatch as patchRequest } from "../../functions/api/portal/requests/[id].ts";
import { onRequestPatch as patchMember } from "../../functions/api/portal/members/[id].ts";
import { onRequestGet as getReports, onRequestPost as postReport } from "../../functions/api/portal/reports/index.ts";
import { loadAccess } from "../portal-permissions.ts";
import { pushEntry, syncCalendar } from "../advanced/notion-calendar.ts";
import { onRequestPatch as legacyCalendarPatch, onRequestDelete as legacyCalendarDelete } from "../../functions/api/portal/advanced/deadlines/[id].ts";
import { onRequestGet as getPlans } from "../../functions/api/portal/plans/index.ts";
import { onRequestPost as postStep } from "../../functions/api/portal/plans/[id]/steps.ts";
import { onRequestGet as getWorkflowTasks, onRequestPost as postWorkflowTask } from "../../functions/api/portal/plans/[id]/workflow-tasks.ts";
import { onRequestPatch as patchPlan } from "../../functions/api/portal/plans/[id].ts";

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
  return {sqlite, db, request, policy, mustPolicy, rule, access};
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
    // Officers may use Finance, Votes and the calendar, but never the admin-only modules, whatever an exception says.
    assert.equal((await f.request(chair,"GET","/api/portal/advanced/training")).status,403);
    assert.equal((await f.request(chair,"GET","/api/portal/advanced/tools")).status,403);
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

test("assigned cross-department steps expose limited event context and cannot edit the host plan",async()=>{
  const f=fixture();
  try {
    f.sqlite.prepare("INSERT INTO event_plans(id,title,event_date,level,department,lead_member_id,needs_purchase,site_event_id,notes,created_by) VALUES(1,'Test event','2026-12-31',2,'Communications',3,1,'private-draft','host-only note',?)").run(chair);
    f.sqlite.prepare("INSERT INTO event_plan_steps(plan_id,step,state,note,link,done_by) VALUES(1,'proposal','done','confidential step note','https://example.com/internal',?)").run(chair);
    f.sqlite.prepare("INSERT INTO event_plans(id,title,event_date,level,department,lead_member_id,needs_purchase,notes,created_by) VALUES(2,'No finance work','2026-12-31',1,'Communications',3,0,'host-only note',?)").run(chair);
    await f.mustPolicy({kind:"enabled",enabled:true});
    const list = () => f.request(other,"GET","/api/portal/plans",undefined,getPlans);
    const step = (actor:string,key:string) => f.request(actor,"POST","/api/portal/plans/1/steps",{step:key,state:"done"},postStep,{id:"1"});
    const r=await list();
    assert.equal(r.status,200,await r.clone().text());
    const {plans}=await r.json();
    assert.deepEqual(plans.map((p:{id:number}) => p.id),[1]);
    assert.equal(plans[0].collaboration_only,true);
    assert.equal(plans[0].title,"Test event");
    assert.equal(plans[0].notes,null);
    assert.equal(plans[0].site_event_id,null);
    assert.equal(plans[0].lead_member_id,null);
    assert.equal(plans[0].created_by,"");
    assert.deepEqual(plans[0].steps.map((s:{key:string}) => s.key),["purchase_sorc"]);
    assert.equal((await step(other,"proposal")).status,403);
    assert.equal((await step(other,"approval")).status,403);
    assert.equal((await step(other,"event_form")).status,403);
    const edit=await step(other,"purchase_sorc");
    assert.equal(edit.status,200,await edit.text());
    assert.equal(f.sqlite.prepare("SELECT state FROM event_plan_steps WHERE plan_id=1 AND step='purchase_sorc'").get()?.state,"done");
    assert.equal((await f.request(other,"PATCH","/api/portal/plans/1",{title:"Not allowed"},patchPlan,{id:"1"})).status,403);
    assert.equal((await step(chair,"purchase_sorc")).status,403);
    const host=await f.request(chair,"GET","/api/portal/plans",undefined,getPlans);
    assert.equal(host.status,200);
    const hostPlan=(await host.json()).plans.find((p:{id:number})=>p.id===1);
    assert.equal(hostPlan.collaboration_only,false);
    assert.equal(hostPlan.notes,"host-only note");
    assert.ok(hostPlan.steps.some((s:{key:string})=>s.key==="proposal"));
    // Explicit view-only and deny rules must still be enforced.
    await f.rule(4,"plans",["view"],"department");
    assert.equal((await step(other,"purchase_sorc")).status,403);
    await f.rule(4,"plans",[],"none");
    assert.equal((await list()).status,403);
  } finally { f.sqlite.close(); }
});

test("own scope does not borrow the host creator's identity for fixed department steps", async()=>{
  const f=fixture();
  try {
    f.sqlite.prepare("INSERT INTO event_plans(id,title,event_date,level,department,lead_member_id,needs_purchase,created_by) VALUES(1,'Test event','2026-12-31',2,'Communications',4,1,?)").run(other);
    await f.mustPolicy({kind:"enabled",enabled:true});
    await f.rule(4,"plans",["view","edit"],"own");
    const r=await f.request(other,"POST","/api/portal/plans/1/steps",{step:"purchase_sorc",state:"done"},postStep,{id:"1"});
    assert.equal(r.status,403);
    assert.equal(f.sqlite.prepare("SELECT count(*) n FROM event_plan_steps").get()?.n,0);
  } finally { f.sqlite.close(); }
});


test("reviewed optional tasks appear for their department and are writable only within scope", async()=>{
  const f=fixture();
  try {
    f.sqlite.prepare("INSERT INTO event_plans(id,title,event_date,level,department,lead_member_id,needs_purchase,notes,created_by) VALUES(1,'Shared event','2027-01-15',1,'Communications',3,0,'Host notes',?)").run(chair);
    const uid=f.sqlite.prepare("SELECT event_uuid FROM event_plans WHERE id=1").get()!.event_uuid as string;
    const task=f.sqlite.prepare("INSERT INTO advanced_deadlines(id,title,kind,category,due_on,department,status,created_by,workflow_event_uuid,workflow_task_key,workflow_due_original) VALUES(?,'Review task','task','events','2027-01-10',?,'todo',?,?,?,'2027-01-10')");
    task.run(501,"Finance",chair,uid,"finance-test");
    task.run(502,"Communications",chair,uid,"comms-test");
    await f.mustPolicy({kind:"enabled",enabled:true});
    const list=()=>f.request(other,"GET","/api/portal/plans",undefined,getPlans);
    const get=(actor:string)=>f.request(actor,"GET","/api/portal/plans/1/workflow-tasks",undefined,getWorkflowTasks,{id:"1"});
    const post=(actor:string,taskId:number,status:string)=>f.request(actor,"POST","/api/portal/plans/1/workflow-tasks",{taskId,status},postWorkflowTask,{id:"1"});
    const result=await list();
    assert.equal(result.status,200,await result.clone().text());
    const {plans,swarmEnabled}=await result.json();
    assert.equal(swarmEnabled,false,"tasks remain visible when generating new plans is disabled");
    assert.equal(plans.length,1);
    assert.equal(plans[0].collaboration_only,true);
    assert.equal(plans[0].notes,null);
    assert.deepEqual(plans[0].steps,[]);
    const finance=await get(other);
    assert.equal(finance.status,200,await finance.clone().text());
    const rows=(await finance.json()).tasks;
    assert.deepEqual(rows.map((r:{id:number})=>r.id),[501]);
    assert.equal(rows[0].can_status,true);
    const host=await get(chair);
    assert.equal(host.status,200);
    assert.equal((await host.json()).tasks.length,2);
    assert.equal((await post(other,502,"done")).status,404);
    assert.equal((await post(chair,501,"done")).status,403);
    assert.equal((await post(other,501,"done")).status,200);
    assert.equal(f.sqlite.prepare("SELECT status FROM advanced_deadlines WHERE id=501").get()?.status,"done");
    assert.equal(f.sqlite.prepare("SELECT count(*) n FROM audit_log WHERE action='workflow_status'").get()?.n,1);
    await f.rule(4,"plans",["view"],"department");
    assert.equal((await post(other,501,"todo")).status,403);
    await f.rule(4,"plans",["view","edit"],"department");
    f.sqlite.prepare("UPDATE event_plans SET status='canceled' WHERE id=1").run();
    assert.equal((await post(other,501,"todo")).status,403);
  } finally {f.sqlite.close();}
});

test("legacy two-way calendar sync and editor cannot modify workflow-owned rows",async()=>{
  const f=fixture();
  try {
    f.sqlite.prepare("INSERT INTO event_plans(id,title,event_date,level,department,needs_purchase,created_by) VALUES(1,'Event','2027-01-15',1,'Communications',0,?)").run(root);
    const uid=f.sqlite.prepare("SELECT event_uuid FROM event_plans WHERE id=1").get()!.event_uuid as string;
    f.sqlite.prepare("INSERT INTO advanced_deadlines(id,title,kind,category,due_on,department,status,created_by,workflow_event_uuid,workflow_task_key) VALUES(501,'Original','task','events','2027-01-10','Finance','todo',?,?,'finance-test')").run(root,uid);
    const env={ADVANCED_NOTION_ENABLED:"true",NOTION_WRITE_TOKEN:"fake-token",NOTION_CALENDAR_SOURCE:"fake-db"};
    let calls=0;
    const fetcher:typeof fetch=async()=>{
      calls++;
      return Response.json({results:[{id:"external-page",last_edited_time:"2026-12-19",properties:{Name:{type:"title",title:[{plain_text:"Untrusted change"}]},"Portal ID":{type:"number",number:501},When:{type:"date",date:{start:"2027-01-11",end:null}}}}],has_more:false,next_cursor:null});
    };
    await pushEntry(env,f.db,501,[],fetcher);
    assert.equal(calls,0);
    const out=await syncCalendar(env,f.db,fetcher);
    assert.equal(calls,1,"query only, no push or trash");
    assert.equal(out.added,0);
    assert.equal(out.from_notion,0);
    assert.equal(f.sqlite.prepare("SELECT title FROM advanced_deadlines WHERE id=501").get()?.title,"Original");
    assert.equal((await f.request(root,"PATCH","/api/portal/advanced/deadlines/501",{title:"Wrong entry"},legacyCalendarPatch,{id:"501"})).status,409);
    assert.equal((await f.request(root,"DELETE","/api/portal/advanced/deadlines/501",undefined,legacyCalendarDelete,{id:"501"})).status,409);
  } finally {f.sqlite.close();}
});

test("shared-context swarm requires enabled feature, host edit access, and reviewed optional tasks",async()=>{
  const {onRequestGet:getSwarm,onRequestPost:postSwarm}=await import("../../functions/api/portal/plans/[id]/swarm.ts");
  const f=fixture();
  try {
    f.sqlite.prepare("INSERT INTO event_plans(id,title,event_date,level,department,lead_member_id,needs_purchase,notes,created_by) VALUES(1,'Swarm event','2027-04-15',2,'Communications',3,1,'private note',?)").run(chair);
    const get=(actor:string)=>f.request(actor,"GET","/api/portal/plans/1/swarm",undefined,getSwarm,{id:"1"});
    const post=(actor:string,body:unknown)=>f.request(actor,"POST","/api/portal/plans/1/swarm",body,postSwarm,{id:"1"});
    assert.equal((await (await get(chair)).json()).enabled,false);
    assert.equal((await post(chair,{action:"plan"})).status,403);
    f.sqlite.prepare("INSERT INTO portal_feature_switches(feature,enabled) VALUES('EVENT_SWARM_ENABLED',1)").run();
    await f.mustPolicy({kind:"enabled",enabled:true});
    assert.equal((await get(other)).status,403);
    assert.equal((await post(other,{action:"plan"})).status,403);
    assert.equal((await post(chair,{action:"plan",hints:{private:"not allowed"}})).status,400);
    const r=await post(chair,{action:"plan",hints:{category:"academic",partnerships:true}});
    assert.equal(r.status,200,await r.clone().text());
    const {run}=await r.json();
    assert.equal(run.mode,"templates");
    assert.ok(run.agents.every((agent:{status:string})=>!!agent.status));
    assert.ok(run.tasks.some((t:{department:string})=>t.department==="Academic Affairs"));
    assert.doesNotMatch(JSON.stringify(run),/private note/);
    const mandatory=run.tasks.find((t:{mandatory:boolean})=>t.mandatory);
    assert.equal((await post(chair,{action:"accept",runId:run.id,taskIds:[mandatory.id]})).status,400);
    const taskIds=run.tasks.filter((t:{mandatory:boolean})=>!t.mandatory).map((t:{id:string})=>t.id);
    const approved=await post(chair,{action:"accept",runId:run.id,taskIds});
    assert.equal(approved.status,200,await approved.clone().text());
    assert.ok((await approved.json()).run.tasks.filter((t:{mandatory:boolean})=>!t.mandatory).every((t:{accepted:boolean})=>t.accepted));
    const count=f.sqlite.prepare("SELECT COUNT(*) n FROM advanced_deadlines WHERE kind='task'").get()?.n;
    assert.equal(count,taskIds.length);
    f.sqlite.prepare("UPDATE event_plans SET event_date='2027-04-22' WHERE id=1").run();
    assert.equal((await post(chair,{action:"accept",runId:run.id,taskIds})).status,409);
  } finally { f.sqlite.close(); }
});

test("role preview is admin-only, synthetic, department-scoped, and read-only", async()=>{
  const f=fixture();
  const path="/api/portal/access-control/preview";
  try {
    await f.mustPolicy({kind:"enabled",enabled:true});
    await f.rule(2,"access-control",["view"],"department");
    await f.rule(3,"website",[],"none"); // Preview intentionally does not use this member's denial.
    assert.equal((await f.request(chair,"GET",path,undefined,getRolePreview)).status,403);
    assert.equal((await f.request(inactive,"GET",path,undefined,getRolePreview)).status,403);
    assert.equal((await f.request(vp,"GET",path+"?department=Finance",undefined,getRolePreview)).status,400);
    assert.equal((await f.request(root,"GET",path+"?position=president&role=officer",undefined,getRolePreview)).status,400);
    assert.equal((await f.request(root,"GET",path+"?position=super_admin",undefined,getRolePreview)).status,400);
    assert.equal((await f.request(root,"POST",path,{},getRolePreview)).status,405);
    const before=f.sqlite.prepare("SELECT * FROM members").all();
    const r=await f.request(vp,"GET",path+"?position=chair&department=Communications",undefined,getRolePreview);
    assert.equal(r.status,200);
    assert.equal(r.headers.get("cache-control"),"no-store");
    const raw=await r.text();
    const preview=JSON.parse(raw);
    assert.deepEqual(preview.departments,["Communications"]);
    assert.ok(preview.currentSections.some((s:{id:string})=>s.id==="website"));
    assert.ok(!preview.currentSections.some((s:{id:string})=>s.id==="access-control"));
    assert.ok(!raw.includes(root) && !raw.includes(chair) && !raw.includes(other));
    assert.deepEqual(f.sqlite.prepare("SELECT * FROM members").all(),before);
    const advisor=await f.request(root,"GET",path+"?position=advisor",undefined,getRolePreview);
    assert.equal(advisor.status,200);
    assert.deepEqual((await advisor.json() as {currentSections:{id:string}[]}).currentSections.map(s=>s.id).sort(),["calendar","departments","home","resources","team"]);
  } finally { f.sqlite.close(); }
});

test("request status snapshots queue transactionally and badges are permission filtered",async()=>{
  const f=fixture();
  try{
    const {onRequestGet:getNotes}=await import("../../functions/api/portal/notifications/index.ts");
    f.sqlite.exec("INSERT INTO requests(kind,details,contact_email) VALUES('feedback','secret feedback','private@example.invalid'),('cosponsor','secret event','private@example.invalid');");
    f.sqlite.exec("INSERT INTO org_requests(kind,org_name,contact_name,contact_email,starts_at,ends_at,purpose) VALUES('equipment','Secret Org','Private Name','private@example.invalid','2027-01-01T12:00:00Z','2027-01-01T14:00:00Z','private purpose'),('lounge','Secret Org','Private Name','private@example.invalid','2027-01-01T12:00:00Z','2027-01-01T14:00:00Z','private purpose');");
    f.sqlite.exec("UPDATE org_requests SET status='approved' WHERE kind='equipment'; UPDATE requests SET status='triage' WHERE kind='feedback';");
    const rows=f.sqlite.prepare("SELECT payload FROM workflow_request_outbox ORDER BY id").all();
    assert.equal(rows.length,6);assert.doesNotMatch(JSON.stringify(rows),/private|secret/i);
    assert.deepEqual(JSON.parse(String(rows[5].payload)),{reference:"GSA-00001",kind:"feedback",status:"triage",revision:2});
    const counts=async(email:string)=>{const r=await f.request(email,"GET","/api/portal/notifications",undefined,getNotes);assert.equal(r.status,200);return (await r.json()).requestCounts;};
    assert.deepEqual(await counts(root),{cosponsor:1,feedback:1,lounge:1,equipment:0,returns:1});
    await f.mustPolicy({kind:"enabled",enabled:true});
    assert.deepEqual(await counts(chair),{});
    await f.rule(3,"requests",["view"],"all");
    assert.deepEqual(await counts(chair),{cosponsor:1,feedback:1});
    await f.rule(3,"requests",["view"],"department");
    assert.deepEqual(await counts(chair),{});
  }finally{f.sqlite.close();}
});

test("department position matrix, all seven organizational roles over six departments, with real middleware",async()=>{
  const { ORG_ROLES }=await import("../department-policy.ts");
  const f=fixture();
  try {
    await f.mustPolicy({kind:"enabled",enabled:true});
    let id=100;
    for (const dep of ["Executive","Communications","Finance","Student Life","Student Governance","Academic Affairs"]) {
      for (const position of ORG_ROLES) {
        const email=`matrix${id}@drexel.edu`;
        const role=["president","evp","vp"].includes(position)?"admin":"officer";
        f.sqlite.prepare("INSERT INTO members(id,email,name,role,department,title) VALUES(?,?,?,?,?,?)").run(id,email,"Fixture "+id,role,dep,position);
        f.sqlite.prepare("INSERT INTO portal_member_positions(member_id,position,updated_by) VALUES(?,?,?)").run(id,position,root);
        const access=await f.access(email);
        assert.equal(access.position, position);
        assert.equal((await f.request(email,"GET","/api/portal/me")).status,200);
        assert.equal((await f.request(email,"GET","/api/portal/calendar?from=2027-01-01&to=2027-01-02")).status,200);
        assert.equal((await f.request(email,"GET","/api/portal/unknown-endpoint")).status,403);
        if (position==="advisor"||position==="volunteer"||position==="member") {
          assert.equal((await f.request(email,"GET","/api/portal/access-control")).status,403);
          assert.equal((await f.request(email,"POST","/api/portal/finance/purchases",{})).status,403);
        }
        if (position==="chair" && dep!=="Communications") assert.equal((await f.request(email,"GET","/api/portal/website")).status,403);
        id++;
      }
    }
  } finally { f.sqlite.close(); }
});

test("advanced checklist counts required legacy credit and supports pre-offboarding without revoking access",async()=>{
  const {trainingStatus}=await import("../advanced/training.ts");
  const {loadChecklists}=await import("../advanced/checklists.ts");
  const f=fixture();
  try {
    f.sqlite.exec("UPDATE advanced_training_modules SET required=0; UPDATE training_modules SET required=0;");
    f.sqlite.exec("INSERT INTO training_modules(slug,title,required) VALUES('fixture-required','Fixture',1);");
    const person={id:3,department:"Communications"};
    assert.equal((await trainingStatus(f.db))(person),false);
    f.sqlite.exec("INSERT INTO training_completions(member_id,module_id,recorded_by) SELECT 3,id,'test' FROM training_modules WHERE slug='fixture-required'");
    assert.equal((await trainingStatus(f.db))(person),true);
    const [leaving]=await loadChecklists(f.db,3,"leaving");
    assert.equal(leaving.kind,"leaving");
    assert.ok(leaving.items.length>0);
    assert.equal(leaving.active,1);
    assert.equal(f.sqlite.prepare("SELECT active FROM members WHERE id=3").get()?.active,1);
  } finally { f.sqlite.close(); }
});

test("missing Notion Docs listing and incomplete pagination preserve cached records",async()=>{
  const {syncDocs}=await import("../advanced/notion-docs.ts");
  const f=fixture();
  try {
    f.sqlite.exec("INSERT INTO library_docs(notion_page_id,slug,title) VALUES('doc-a','fixture','Fixture');");
    const env={ADVANCED_NOTION_ENABLED:"true",NOTION_WRITE_TOKEN:"fixture-token",NOTION_DOCS_SOURCE:"fixture-docs"};
    const fetcher:typeof fetch=async(input)=>{
      if(String(input).includes("/query")) return Response.json({results:[],has_more:false,next_cursor:null});
      return new Response(null,{status:404});
    };
    const result=await syncDocs(env,f.db,fetcher);
    assert.equal(result.removed,0);
    assert.equal(result.problems.length,1);
    assert.equal(f.sqlite.prepare("SELECT count(*) n FROM library_docs").get()?.n,1);
    await assert.rejects(syncDocs(env,f.db,async()=>Response.json({results:[],has_more:true,next_cursor:null})),/Incomplete/);
    assert.equal(f.sqlite.prepare("SELECT count(*) n FROM library_docs").get()?.n,1);
  } finally { f.sqlite.close(); }
});

test("calendar preserves both copies on concurrent edits and blocks credential sharing",async()=>{
  const {fromPage,calendarSetup}=await import("../advanced/notion-calendar.ts");
  const {docsSetup}=await import("../advanced/notion-docs.ts");
  const f=fixture();
  try {
    const make=(title:string)=>({id:"fixture-page",last_edited_time:"2026-12-20",properties:{Name:{type:"title",title:[{plain_text:title}]},When:{type:"date",date:{start:"2027-01-10",end:null}}}} as const);
    const before=fromPage(make("Original") as unknown as Parameters<typeof fromPage>[0]);
    f.sqlite.prepare("INSERT INTO advanced_deadlines(id,title,category,kind,due_on,created_by,updated_at,notion_page_id,notion_hash,notion_synced_at) VALUES(301,'Local edit','other','deadline','2027-01-10',?,'2026-12-21T00:01:00Z','fixture-page',?,'2026-12-21T00:00:00Z')").run(root,before.hash);
    const env={ADVANCED_NOTION_ENABLED:"true",NOTION_WRITE_TOKEN:"fixture-token",NOTION_CALENDAR_SOURCE:"fixture-source"};
    let calls=0;
    const result=await syncCalendar(env,f.db,async(input,init)=>{
      calls++;
      assert.equal(init?.method,"POST");
      assert.match(String(input),/query$/);
      return Response.json({results:[make("Remote edit")],has_more:false,next_cursor:null});
    });
    assert.equal(result.conflicts,1);
    assert.equal(calls,1);
    assert.equal(f.sqlite.prepare("SELECT title FROM advanced_deadlines WHERE id=301").get()?.title,"Local edit");
    assert.equal(calendarSetup({...env,NOTION_TOKEN:env.NOTION_WRITE_TOKEN}),null);
    assert.equal(docsSetup({...env,NOTION_DOCS_SOURCE:env.NOTION_CALENDAR_SOURCE}),null);
  } finally {f.sqlite.close();}
});

test("resume bytes recover from migrated SQLite and cannot be read by a peer",async()=>{
  const {onRequestGet:getFile}=await import("../../functions/api/portal/members/[id]/files/[kind].ts");
  const f=fixture();
  try {
    const bytes=new TextEncoder().encode("%PDF-1.7 fake fixture");
    f.sqlite.prepare("INSERT INTO member_files(member_id,kind,type,size,data,version) VALUES(3,'resume','application/pdf',?,?,'fixture')").run(bytes.length,bytes);
    const req=(actor:string)=>f.request(actor,"GET","/api/portal/members/3/files/resume",undefined,getFile,{id:"3",kind:"resume"});
    assert.equal((await req(other)).status,403);
    for(const actor of [root,chair]){
      const r=await req(actor);
      assert.equal(r.status,200);
      assert.equal(r.headers.get("cache-control"),"no-store");
      assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes);
    }
  }finally{f.sqlite.close();}
});

test("HQ proposal and reconciliation routes require protected root even with legacy or organizational policy",async()=>{
  const {onRequestGet:getReview}=await import("../../functions/api/portal/access-control/reconciliation.ts");
  const {onRequestGet:getWorkflow}=await import("../../functions/api/portal/access-control/workflow.ts");
  const f=fixture();
  try{
    for(const enabled of [0,1]){
      f.sqlite.prepare("UPDATE portal_policy_settings SET enabled=? WHERE id=1").run(enabled);
      for(const [path,handler] of [["/api/portal/access-control/reconciliation?kind=training",getReview],["/api/portal/access-control/workflow",getWorkflow]] as const){
        assert.equal((await f.request(root,"GET",path,undefined,handler)).status,200);
        for(const email of [vp,chair,other,peer]) assert.equal((await f.request(email,"GET",path,undefined,handler)).status,403);
      }
    }
  }finally{f.sqlite.close();}
});
