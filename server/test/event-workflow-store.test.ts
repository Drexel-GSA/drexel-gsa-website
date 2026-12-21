import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readdirSync,readFileSync } from "node:fs";
import type { D1Database,D1PreparedStatement,D1Result } from "../types.ts";
import { getWorkflowEvent, getPlannerRun, savePlannerRun, acceptPlannerRun } from "../event-workflow-store.ts";
import { planEventSwarm, type EventSwarmTask } from "../event-swarm.ts";
import { DEFAULT_SL_LEAD } from "../event-plans.ts";

function fixture(){
  const sqlite=new DatabaseSync(":memory:");
  for(const file of readdirSync(new URL("../migrations/",import.meta.url)).filter(f=>f.endsWith(".sql")).sort()){
    sqlite.exec(readFileSync(new URL("../migrations/"+file,import.meta.url),"utf8"));
  }
  const db={
    prepare(sql:string){
      const stmt=(args:SQLInputValue[]=[]):D1PreparedStatement=>({
        bind:(...v:unknown[])=>stmt(v as SQLInputValue[]),
        first:async <T>()=>(sqlite.prepare(sql).get(...args)??null) as T|null,
        all:async <T>()=>{
          const results=sqlite.prepare(sql).all(...args) as T[];
          const meta=sqlite.prepare("SELECT changes() changes,last_insert_rowid() last_row_id").get() as {changes:number;last_row_id:number};
          return {success:true,results,meta};
        },
        run:async()=>{const out=sqlite.prepare(sql).run(...args);return {success:true,results:[],meta:{changes:Number(out.changes),last_row_id:Number(out.lastInsertRowid)}};},
      });return stmt();
    },
    batch:async(stmts:D1PreparedStatement[])=>{
      sqlite.exec("BEGIN");
      try{const out:D1Result[]=[];for(const stmt of stmts)out.push(await stmt.all());sqlite.exec("COMMIT");return out;}
      catch(e){sqlite.exec("ROLLBACK");throw e;}
    },
  } satisfies D1Database;
  sqlite.prepare("INSERT INTO members(email,name,role,department) VALUES(?,?,?,?)").run("life@drexel.edu","Life","officer","Student Life");
  const id=Number(sqlite.prepare("INSERT INTO event_plans(title,department,event_date,level,needs_purchase,created_by,notes) VALUES(?,?,?,?,?,?,?)")
    .run("Winter activity","Communications","2027-04-15",2,1,"host@drexel.edu","private note").lastInsertRowid);
  return {sqlite,db,id};
}
const count=(s:DatabaseSync,table:string)=>(s.prepare(`SELECT count(*) AS n FROM ${table}`).get() as {n:number}).n;
async function generate(f:ReturnType<typeof fixture>){
  const plan=(await getWorkflowEvent(f.db,f.id))!;
  const result=await planEventSwarm(plan,DEFAULT_SL_LEAD,{now:"2027-01-01"});
  return {plan,result,run:await savePlannerRun(f.db,{planId:plan.id,revision:plan.workflow_revision,context:result.context,agentResults:result.agents,tasks:result.tasks,mode:result.mode,actor:"host@drexel.edu"})};
}
const lifeTasks = (tasks:EventSwarmTask[])=>tasks.filter(t=>t.department==="Student Life"&&!t.mandatory).map(t=>t.key);

test("planner stores immutable structured snapshots, accepts optional tasks once across runs, and sends outbox records",async()=>{
  const f=fixture();
  try{
    const {plan,run}=await generate(f);
    assert.match(plan.event_uuid,/^[0-9a-f]{32}$/);
    assert.equal(run.status,"ready");
    assert.ok(run.tasks.some(t=>t.mandatory));
    assert.equal(count(f.sqlite,"advanced_deadlines"),0);
    assert.equal(count(f.sqlite,"event_workflow_outbox"),2);
    assert.doesNotMatch(JSON.stringify(f.sqlite.prepare("SELECT payload FROM event_workflow_outbox").all()),/private note/);
    const ids=lifeTasks(run.tasks);
    const mandatory=run.tasks.find(t=>t.mandatory)!;
    const accept=(runId:string,taskIds:string[])=>acceptPlannerRun(f.db,{planId:f.id,runId,taskIds,actor:"host@drexel.edu"});
    await assert.rejects(accept(run.id,[mandatory.key]),/optional/);
    const dependent=run.tasks.find(t=>!t.mandatory&&t.dependsOn.some(k=>k.startsWith("swarm.")))!;
    await assert.rejects(accept(run.id,[dependent.key]),/prerequisite/);
    const accepted=await accept(run.id,ids);
    assert.equal(accepted.status,"accepted");
    assert.equal(count(f.sqlite,"advanced_deadlines"),ids.length+1);
    assert.equal(count(f.sqlite,"event_workflow_outbox"),ids.length+2);
    const notifications=count(f.sqlite,"notifications");
    assert.equal(notifications,ids.length);
    await accept(run.id,ids);
    assert.equal(count(f.sqlite,"advanced_deadlines"),ids.length+1);
    assert.equal(count(f.sqlite,"notifications"),notifications);
    const rerun=(await generate(f)).run;
    assert.ok(rerun.tasks.filter(t=>ids.includes(t.key)).every(t=>t.acceptedAt&&t.deadlineId));
    await accept(rerun.id,ids);
    assert.equal(count(f.sqlite,"notifications"),notifications);
    assert.equal(count(f.sqlite,"event_workflow_outbox"),ids.length+2);
    assert.equal((await getPlannerRun(f.db,f.id))!.id,rerun.id);
  }finally{f.sqlite.close();}
});

test("rescheduling preserves completed work, shifts open due dates, and invalidates stale snapshots",async()=>{
  const f=fixture();
  try{
    const {run,plan,result}=await generate(f);
    const ids=lifeTasks(run.tasks);
    await acceptPlannerRun(f.db,{planId:f.id,runId:run.id,taskIds:ids,actor:"host"});
    f.sqlite.prepare("UPDATE advanced_deadlines SET status='done',done_at='2027-01-02' WHERE workflow_task_key=?").run(ids[0]);
    const completeJobs=f.sqlite.prepare("SELECT revision,payload FROM event_workflow_outbox WHERE target='notion_task' AND record_key=? ORDER BY revision").all(ids[0]) as {revision:number;payload:string}[];
    assert.equal(completeJobs.length,2);
    assert.equal(completeJobs[1].revision,2);
    assert.equal(JSON.parse(completeJobs[1].payload).status,"done");
    const before=f.sqlite.prepare("SELECT workflow_task_key,due_on FROM advanced_deadlines WHERE kind='task' ORDER BY workflow_task_key").all() as {workflow_task_key:string;due_on:string}[];
    f.sqlite.prepare("UPDATE event_plans SET event_date='2027-04-22' WHERE id=?").run(f.id);
    const revised=(await getWorkflowEvent(f.db,f.id))!;
    assert.equal(revised.event_uuid,plan.event_uuid);
    assert.equal(revised.workflow_revision,plan.workflow_revision+1);
    const after=f.sqlite.prepare("SELECT workflow_task_key,due_on,workflow_review_required FROM advanced_deadlines WHERE kind='task' ORDER BY workflow_task_key").all() as {workflow_task_key:string;due_on:string;workflow_review_required:number}[];
    for(const row of after){
      const old=before.find(t=>t.workflow_task_key===row.workflow_task_key)!;
      if(row.workflow_task_key===ids[0])assert.equal(row.due_on,old.due_on);
      else{assert.equal(Date.parse(row.due_on)-Date.parse(old.due_on),7*864e5);assert.equal(row.workflow_review_required,1);}
    }
    await assert.rejects(acceptPlannerRun(f.db,{planId:f.id,runId:run.id,taskIds:ids,actor:"host"}),/changed/);
    await assert.rejects(savePlannerRun(f.db,{planId:f.id,revision:plan.workflow_revision,context:result.context,agentResults:result.agents,tasks:result.tasks,mode:result.mode,actor:"host"}),/changed/);
    assert.equal(count(f.sqlite,"event_planner_runs"),1);
  }finally{f.sqlite.close();}
});

test("manual Notion delivery is opt-in, claims one row, and serializes concurrent requests",async()=>{
  const {deliverNextNotion}=await import("../workflow-delivery.ts");
  const f=fixture();
  const env={WORKFLOW_NOTION_WRITE_ENABLED:"true",WORKFLOW_NOTION_TOKEN:"test-token",WORKFLOW_NOTION_EVENTS_SOURCE:"a".repeat(32)};
  const actor="host@drexel.edu";
  let release!:()=>void;
  let entered!:()=>void;
  const enteredPromise=new Promise<void>(r=>{entered=r});
  const gate=new Promise<void>(r=>{release=r});
  let calls=0;
  const fake:typeof fetch=async(url)=>{
    calls++;
    if(String(url).endsWith("/query")) {entered();await gate;return new Response(JSON.stringify({results:[],has_more:false,next_cursor:null}));}
    return new Response(JSON.stringify({id:"b".repeat(32)}));
  };
  try {
    await assert.rejects(deliverNextNotion(f.db,{...env,WORKFLOW_NOTION_WRITE_ENABLED:"false"},actor,fake),/disabled/);
    const first=deliverNextNotion(f.db,env,actor,fake);
    await enteredPromise;
    try {assert.equal((await deliverNextNotion(f.db,env,actor,fake)).state,"idle");} finally {release();}
    assert.equal((await first).state,"synced");
    assert.equal(calls,2);
    assert.deepEqual(f.sqlite.prepare("SELECT state FROM event_workflow_outbox WHERE target='notion_event'").get()?.state,"synced");
    assert.deepEqual(f.sqlite.prepare("SELECT state FROM event_workflow_outbox WHERE target='sanity_draft'").get()?.state,"pending");
  } finally {f.sqlite.close();}
});

test("scheduled batch archives only public website revisions and deduplicates repeated scans",async()=>{
  const {runWorkflowBatch}=await import("../workflow-engine.ts");
  const f=fixture();
  const env={WORKFLOW_NOTION_WRITE_ENABLED:"true",WORKFLOW_WEBSITE_ARCHIVE_ENABLED:"true",WORKFLOW_NOTION_TOKEN:"dedicated-secret",WORKFLOW_NOTION_EVENTS_SOURCE:"1".repeat(32),WORKFLOW_NOTION_WEBSITE_SOURCE:"2".repeat(32),SANITY_PROJECT_ID:"testproject"};
  let notionWrites=0, scans=0;
  const keys=new Map<string,unknown>();
  let key="";
  const fake:typeof fetch=async(url,init)=>{
    if(String(url).includes("sanity.io")) {
      scans++;
      assert.equal(new URL(String(url)).searchParams.get("perspective"),"published");
      assert.equal(new Headers(init?.headers).has("authorization"),false);
      return Response.json({result:[{_id:"event1",_rev:"revision1",_type:"event",title:"Public event",summary:"Public summary",private_notes:"do not copy",body:[{_type:"block",children:[{_type:"span",text:"Public body",private:"secret"}]}]}]});
    }
    const body=JSON.parse(String(init?.body));
    if(String(url).endsWith("/query")){
      key=body.filter.property==="Portal ID"?body.filter.rich_text.equals:"";
      return Response.json({results:keys.has(key)?[keys.get(key)]:[],has_more:false,next_cursor:null});
    }
    notionWrites++;
    assert.doesNotMatch(JSON.stringify(body),/do not copy|private note|secret/);
    for(const prop of Object.values(body.properties) as Record<string,unknown>[]) prop.type=prop.title?"title":prop.rich_text?"rich_text":"number";
    const record={id:"9".repeat(32),properties:body.properties};keys.set(key,record);
    return Response.json(record);
  };
  try {
    assert.equal((await runWorkflowBatch(f.db,{...env,WORKFLOW_NOTION_WRITE_ENABLED:"false"},"test",fake)).state,"disabled");
    assert.equal(notionWrites,0);
    await runWorkflowBatch(f.db,env,"test",fake);
    await runWorkflowBatch(f.db,env,"test",fake);
    assert.equal(notionWrites,2);
    assert.equal(scans,2);
    assert.equal(count(f.sqlite,"workflow_website_outbox"),1);
    assert.equal(f.sqlite.prepare("SELECT state FROM workflow_website_outbox").get()?.state,"synced");
    assert.equal(f.sqlite.prepare("SELECT state FROM event_workflow_outbox WHERE target='sanity_draft'").get()?.state,"pending");
  } finally {f.sqlite.close();}
});

test("Sanity draft requires explicit opt-in, claims the current revision, never includes private event info or publishes",async()=>{
  const {createApprovedDraft,draftCandidates}=await import("../workflow-sanity.ts");
  const f=fixture();
  try {
    const candidate=(await draftCandidates(f.db))[0];
    assert.ok(candidate);
    let calls=0;
    const fake:typeof fetch=async(url,init)=>{
      calls++;
      assert.equal(init?.redirect,"manual");
      if(String(url).includes("/query/")) return Response.json({result:0});
      const {mutations}=JSON.parse(String(init?.body));
      assert.equal(mutations.length,1);
      const draft=mutations[0].create;
      assert.match(draft._id,/^drafts\.workflow-/);
      assert.deepEqual(Object.keys(draft).sort(),["_id","_type","slug","status","title"]);
      assert.doesNotMatch(JSON.stringify(draft),/private note|host@|2027-04-15/);
      return Response.json({results:[{id:draft._id,operation:"create"}]});
    };
    const env={WORKFLOW_SANITY_DRAFT_ENABLED:"true",SANITY_PROJECT_ID:"testproject",SANITY_WRITE_TOKEN:"test-only"};
    await assert.rejects(createApprovedDraft(f.db,{},"test",candidate.id,fake),/disabled/);
    assert.equal(calls,0);
    assert.equal((await createApprovedDraft(f.db,env,"test",candidate.id,fake)).state,"synced");
    assert.equal(calls,2);
    assert.match(String(f.sqlite.prepare("SELECT site_event_id FROM event_plans").get()?.site_event_id),/^workflow-/);
    assert.equal((await draftCandidates(f.db)).length,0);
    await assert.rejects(createApprovedDraft(f.db,env,"test",candidate.id,fake),/Candidate changed/);
    assert.equal(calls,2);
  }finally{f.sqlite.close();}
});
