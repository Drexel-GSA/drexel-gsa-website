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

test("HQ inbound proposals preserve verified snapshot, require manual review, and return through outbox",async()=>{
  const {scanInbound,decideInbound,parseInbound,listInbound}=await import("../workflow-inbound.ts");
  const {previewWorkflowSync,workflowNotionInput,digest}=await import("../workflow-sync.ts");
  const f=fixture();
  try{
    const row=f.sqlite.prepare("SELECT payload FROM event_workflow_outbox WHERE target='notion_event'").get()!;
    const projection=previewWorkflowSync(workflowNotionInput("notion_event",row.payload));
    f.sqlite.prepare("UPDATE event_workflow_outbox SET state='synced' WHERE target='notion_event'").run();
    const r=(s:string)=>[{type:"text",plain_text:s,text:{content:s}}];
    const page={id:"c".repeat(32),properties:{
      Name:{type:"title",title:r(projection.title)},
      "Portal ID":{type:"rich_text",rich_text:r(projection.key)},
      "Portal Revision":{type:"number",number:projection.revision},
      "Portal Snapshot":{type:"rich_text",rich_text:r(projection.snapshot)},
      "Portal Digest":{type:"rich_text",rich_text:r(await digest(projection))},
      "Portal Change Request":{type:"rich_text",rich_text:r(JSON.stringify({request_id:"one",title:"Revised winter event",event_date:"2027-04-22"}))}
    }};
    let calls=0;
    const fetcher:typeof fetch=async(url,init)=>{calls++;assert.match(String(url),/^https:\/\/api.notion.com\/v1\/data_sources\//);assert.equal(init?.redirect,"manual");return Response.json({results:[page],has_more:false,next_cursor:null});};
    const env={WORKFLOW_INBOUND_REVIEW_ENABLED:"true",WORKFLOW_NOTION_TOKEN:"test-token",WORKFLOW_NOTION_EVENTS_SOURCE:"d".repeat(32)};
    assert.equal((await scanInbound(f.db,{},fetcher)).configured,false);
    assert.equal(calls,0);
    assert.equal((await scanInbound(f.db,env,fetcher)).added,1);
    assert.equal((await scanInbound(f.db,env,fetcher)).added,0);
    assert.equal(f.sqlite.prepare("SELECT title FROM event_plans").get()?.title,"Winter activity");
    const id=Number((await listInbound(f.db))[0] && f.sqlite.prepare("SELECT id FROM workflow_inbound_proposals").get()?.id);
    assert.equal((await decideInbound(f.db,id,"root@drexel.edu","apply")).state,"applied");
    assert.equal(f.sqlite.prepare("SELECT title FROM event_plans").get()?.title,"Revised winter event");
    assert.equal(f.sqlite.prepare("SELECT state FROM workflow_inbound_proposals").get()?.state,"applied");
    assert.equal(count(f.sqlite,"event_workflow_outbox"),4);
    await assert.rejects(decideInbound(f.db,id,"root@drexel.edu","apply"),/not found/);
    page.properties["Portal Change Request"].rich_text=r(JSON.stringify({request_id:"stale",title:"Wrong date"}));
    assert.equal((await scanInbound(f.db,env,fetcher)).added,1);
    const stale=Number(f.sqlite.prepare("SELECT id FROM workflow_inbound_proposals WHERE state='pending'").get()?.id);
    assert.equal((await decideInbound(f.db,stale,"root@drexel.edu","apply")).state,"stale");
    assert.equal(f.sqlite.prepare("SELECT title FROM event_plans").get()?.title,"Revised winter event");
    page.properties["Portal Digest"].rich_text=r("forged");
    assert.equal((await scanInbound(f.db,env,fetcher)).rejected,1);
    for(const value of [{request_id:"x",status:"done"},{request_id:"x",department:"Finance"},{request_id:"x",event_date:"2027-02-30"},{request_id:"x",needs_purchase:true}])assert.throws(()=>parseInbound("notion_event",JSON.stringify(value)));
    assert.throws(()=>parseInbound("notion_task",JSON.stringify({request_id:"x",status:"done",department:"Finance"})));
    assert.deepEqual(parseInbound("notion_task",JSON.stringify({request_id:"x",status:"done"})).patch,{status:"done"});
  }finally{f.sqlite.close();}
});

test("reviewed training links are evidence, not credit transfers; scheduler lock prevents overlap",async()=>{
  const {reconciliationReport,recordReconciliation}=await import("../workflow-reconciliation.ts");
  const {withNotionLock}=await import("../advanced/notion-lock.ts");
  const worker=(await import("../workers/workflow.ts")).default;
  const f=fixture();
  try{
    const report=await reconciliationReport(f.db,"training");
    assert.ok(report.legacy.length&&report.advanced.length);
    const old=(report.legacy[0] as {id:number}).id,advanced=(report.advanced[0] as {id:number}).id;
    await recordReconciliation(f.db,"training",old,advanced,"Compared lesson content manually","root");
    assert.equal(count(f.sqlite,"workflow_reconciliation"),1);
    assert.equal(count(f.sqlite,"training_completions"),0);
    assert.equal(count(f.sqlite,"advanced_training_completions"),0);
    await assert.rejects(recordReconciliation(f.db,"training",old,advanced,"Duplicate reviewed mapping","root"),/already be linked/);
    const result=await withNotionLock(f.db,"calendar",async()=>{assert.equal(await withNotionLock(f.db,"calendar",async()=>42),null);return 1;});
    assert.equal(result,1);
    assert.equal(await withNotionLock(f.db,"calendar",async()=>2),2);
    await worker.scheduled({}, {DB:f.db,WORKFLOW_AUTO_SYNC_ENABLED:"true"});
    assert.equal(f.sqlite.prepare("SELECT state FROM workflow_scheduler_state").get()?.state,"complete");
  } finally {f.sqlite.close();}
});

test("finance reconciliation lists qualified spend IDs and records evidence without altering either ledger",async()=>{
  const {reconciliationReport,recordReconciliation}=await import("../workflow-reconciliation.ts");
  const f=fixture();
  try{
    const member=f.sqlite.prepare("SELECT id FROM members WHERE email=?").get("life@drexel.edu")!.id;
    assert.deepEqual((await reconciliationReport(f.db,"finance")).legacy,[]);
    f.sqlite.prepare("INSERT INTO purchases(id,fiscal_year,department,title,amount_cents,actual_cents,requested_by) VALUES(?,?,?,?,?,?,?)").run(11,"FY27","Student Life","Synthetic purchase",1200,1100,member);
    f.sqlite.prepare("INSERT INTO fin_years(id,label,starts_on,ends_on,created_by) VALUES(?,?,?,?,?)").run(21,"FY27","2026-07-01","2027-06-30","root");
    f.sqlite.prepare("INSERT INTO fin_budgets(id,year_id,name) VALUES(?,?,?)").run(31,21,"Synthetic budget");
    f.sqlite.prepare("INSERT INTO fin_spend(id,budget_id,item,amount_cents,requested_by) VALUES(?,?,?,?,?)").run(42,31,"Synthetic purchase",1100,"root");
    f.sqlite.prepare("INSERT INTO fin_spend(id,budget_id,item,amount_cents,requested_by) VALUES(?,?,?,?,?)").run(41,31,"Other synthetic purchase",900,"root");
    const report=await reconciliationReport(f.db,"finance");
    assert.deepEqual(report.legacy.map(r=>r.id),[11]);
    assert.deepEqual(report.advanced.map(r=>r.id),[41,42]);
    const snapshot=()=>JSON.stringify([f.sqlite.prepare("SELECT * FROM purchases ORDER BY id").all(),f.sqlite.prepare("SELECT * FROM fin_spend ORDER BY id").all()]);
    const before=snapshot();
    await recordReconciliation(f.db,"finance",11,42,"Synthetic reviewed correspondence","root");
    const after=await reconciliationReport(f.db,"finance");
    assert.equal(after.links.length,1);
    assert.equal(after.links[0].needs_review,false);
    assert.equal(snapshot(),before);
    await assert.rejects(recordReconciliation(f.db,"finance",11,41,"Duplicate legacy link","root"),/already be linked/);
  }finally{f.sqlite.close();}
});

test("local event rehearsal: generated departmental task, reviewed acceptance, Notion mirror, reviewed task completion and outbound new revision",async()=>{
  const {scanInbound,decideInbound}=await import("../workflow-inbound.ts");
  const {deliverNextNotion}=await import("../workflow-delivery.ts");
  const f=fixture();
  const pages=new Map<string,Record<string,unknown>>();
  const env={WORKFLOW_NOTION_WRITE_ENABLED:"true",WORKFLOW_INBOUND_REVIEW_ENABLED:"true",WORKFLOW_NOTION_TOKEN:"dedicated-test",WORKFLOW_NOTION_EVENTS_SOURCE:"a".repeat(32),WORKFLOW_NOTION_TASKS_SOURCE:"b".repeat(32)};
  const fetcher:typeof fetch=async(url,init)=>{
    const body=JSON.parse(String(init?.body));const target=String(url).includes("/data_sources/"+env.WORKFLOW_NOTION_EVENTS_SOURCE)?"event":"task";
    if(String(url).endsWith("/query")){
      const results=body.filter.property==="Portal ID"?[pages.get(body.filter.rich_text.equals)].filter(Boolean):[...pages.entries()].filter(([k,p])=>k.startsWith(target+":")&&!!(p.properties as Record<string,unknown>)["Portal Change Request"]).map(([,p])=>p);
      return Response.json({results,has_more:false,next_cursor:null});
    }
    const props=body.properties as Record<string,{title?:unknown[];rich_text?:{text:{content:string}}[];type?:string}>;
    for(const prop of Object.values(props))prop.type=prop.title?"title":prop.rich_text?"rich_text":"number";
    const key=props["Portal ID"].rich_text![0].text.content;
    const page=pages.get(key)??{id:(pages.size+1).toString(16).padStart(32,"0"),properties:{}};
    page.properties={...page.properties as object,...props};pages.set(key,page);return Response.json(page);
  };
  try{
    const {plan,run}=await generate(f);
    const ids=lifeTasks(run.tasks);
    assert.ok(ids.length>0);
    await acceptPlannerRun(f.db,{planId:plan.id,runId:run.id,taskIds:ids,actor:"host@drexel.edu"});
    for(let i=0;i<ids.length+1;i++)assert.equal((await deliverNextNotion(f.db,env,"root",fetcher)).state,"synced");
    const key="task:"+plan.event_uuid+":"+ids[0],page=pages.get(key)!;
    (page.properties as Record<string,unknown>)["Portal Change Request"]={type:"rich_text",rich_text:[{type:"text",text:{content:JSON.stringify({request_id:"task-done",status:"done"})}}]};
    assert.equal((await scanInbound(f.db,env,fetcher)).added,1);
    assert.notEqual(f.sqlite.prepare("SELECT status FROM advanced_deadlines WHERE workflow_task_key=?").get(ids[0])?.status,"done");
    const proposal=Number(f.sqlite.prepare("SELECT id FROM workflow_inbound_proposals").get()?.id);
    assert.equal((await decideInbound(f.db,proposal,"root","apply")).state,"applied");
    assert.equal(f.sqlite.prepare("SELECT status FROM advanced_deadlines WHERE workflow_task_key=?").get(ids[0])?.status,"done");
    assert.equal((await deliverNextNotion(f.db,env,"root",fetcher)).state,"synced");
    const synced=pages.get(key)!.properties as Record<string,{rich_text:{text:{content:string}}[]}>;
    assert.equal(JSON.parse(synced["Portal Snapshot"].rich_text.map(x=>x.text.content).join("")).status,"done");
    assert.equal((await scanInbound(f.db,env,fetcher)).added,0);
  }finally{f.sqlite.close();}
});

test("full event rehearsal: shared-context AI, human acceptance, Notion event and task mirrors, draft gate", async () => {
  const {deliverNextNotion}=await import("../workflow-delivery.ts");
  const {createApprovedDraft,draftCandidates}=await import("../workflow-sanity.ts");
  const {randomUUID}=await import("node:crypto");
  const f=fixture();
  try {
    f.sqlite.prepare("UPDATE event_plans SET level=3,department='Student Life' WHERE id=?").run(f.id);
    const plan=(await getWorkflowEvent(f.db,f.id))!;
    const snapshots:unknown[]=[];
    const result=await planEventSwarm(plan,DEFAULT_SL_LEAD,{
      now:"2027-01-01",
      hints:{category:"academic",publicity:true,volunteers:true,equipment:true,partnerships:true},
      ai:{run:async(_model,input)=>{
        const request=JSON.parse((input as {messages:{content:string}[]}).messages[1].content);
        snapshots.push(request.snapshot);
        assert.doesNotMatch(JSON.stringify(input),/private note|host@drexel.edu/);
        return {response:{keys:(request.agent==="Cross-department coordinator"?request.candidates.slice(0,8):request.agent==="Communications"?request.candidates.slice(0,1):[]).map((c:{key:string})=>c.key)}};
      }}
    });
    assert.equal(result.mode,"swarm");
    assert.equal(snapshots.length,7);
    for(const snapshot of snapshots) assert.deepEqual(snapshot,snapshots[0]);
    const run=await savePlannerRun(f.db,{planId:f.id,revision:plan.workflow_revision,context:result.context,agentResults:result.agents,tasks:result.tasks,mode:result.mode,actor:"host@drexel.edu"});
    assert.equal(count(f.sqlite,"advanced_deadlines"),0);
    const optional=run.tasks.filter(t=>!t.mandatory);
    assert.ok(new Set(optional.map(t=>t.department)).size>=4);
    await acceptPlannerRun(f.db,{planId:f.id,runId:run.id,taskIds:optional.map(t=>t.key),actor:"host@drexel.edu"});
    const pages=new Map<string,{id:string;properties:Record<string,unknown>}>();
    const lookup=new Map<string,string>();
    const eventSource="1".repeat(32), taskSource="2".repeat(32);
    let creates=0, updates=0, drafts=0;
    const fake:typeof fetch=async(url,init)=>{
      const path=new URL(String(url)).pathname;
      const body=JSON.parse(String(init?.body??"{}"));
      assert.doesNotMatch(JSON.stringify(body),/private note|host@drexel.edu/);
      if(String(url).includes("sanity.io")) {
        if(path.includes("/query/")) return Response.json({result:0});
        const draft=body.mutations[0].create;
        assert.match(draft._id,/^drafts\.workflow-/);
        assert.equal(body.mutations.length,1);
        drafts++;
        return Response.json({results:[{id:draft._id,operation:"create"}]});
      }
      if(path.endsWith("/query")){
        const source=path.split("/").at(-2)!;
        assert.ok([eventSource,taskSource].includes(source));
        const id=lookup.get(source+":"+body.filter.rich_text.equals);
        return Response.json({results:id?[pages.get(id)]:[],has_more:false,next_cursor:null});
      }
      const props=body.properties;
      for(const prop of Object.values(props) as Record<string,unknown>[]) prop.type=prop.title?"title":prop.rich_text?"rich_text":"number";
      if(init?.method==="PATCH"){
        const id=path.split("/").at(-1)!;
        assert.ok(pages.has(id));updates++;
        const page={id,properties:props};pages.set(id,page);return Response.json(page);
      }
      assert.ok([eventSource,taskSource].includes(body.parent.data_source_id));
      const key=body.parent.data_source_id+":"+props["Portal ID"].rich_text[0].text.content;
      assert.ok(!lookup.has(key));creates++;
      const id=randomUUID().replaceAll("-","");
      const page={id,properties:props};lookup.set(key,id);pages.set(id,page);return Response.json(page);
    };
    const env={WORKFLOW_NOTION_WRITE_ENABLED:"true",WORKFLOW_NOTION_TOKEN:"fixture-only",WORKFLOW_NOTION_EVENTS_SOURCE:eventSource,WORKFLOW_NOTION_TASKS_SOURCE:taskSource,WORKFLOW_SANITY_DRAFT_ENABLED:"true",SANITY_PROJECT_ID:"testproject",SANITY_WRITE_TOKEN:"fixture-only"};
    async function drain(){
      for(let i=0;i<100;i++){
        const delivery=await deliverNextNotion(f.db,env,"fixture",fake);
        if(delivery.state==="idle")return;
        assert.equal(delivery.state,"synced");
      }
      assert.fail("Queue did not drain");
    }
    await drain();
    assert.equal(creates,optional.length+1);
    assert.equal(drafts,0);
    const updatesBeforeCompletion=updates;
    const row=f.sqlite.prepare("SELECT id FROM advanced_deadlines WHERE kind='task' LIMIT 1").get()!;
    f.sqlite.prepare("UPDATE advanced_deadlines SET status='done',done_at='2027-01-02' WHERE id=?").run(row.id!);
    await drain();
    assert.equal(updates,updatesBeforeCompletion+1);
    assert.equal(pages.size,optional.length+1);
    const candidate=(await draftCandidates(f.db))[0]!;
    await assert.rejects(createApprovedDraft(f.db,{},"fixture",candidate.id,fake),/disabled/);
    assert.equal(drafts,0);
    assert.equal((await createApprovedDraft(f.db,env,"fixture",candidate.id,fake)).state,"synced");
    assert.equal(drafts,1);
    await drain();
    assert.equal(creates,optional.length+1);
  }finally{f.sqlite.close();}
});
