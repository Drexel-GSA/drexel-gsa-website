import assert from "node:assert/strict";
import { test } from "node:test";
import { workflowNotionInput, previewWorkflowSync, pushWorkflowNotion, type WorkflowNotionEnv } from "../workflow-sync.ts";
const eid="a".repeat(32), source="b".repeat(32), sid="c".repeat(32), tid="d".repeat(32), pid="e".repeat(32);
const event = {event_uuid:eid,workflow_revision:1,title:"Graduate Event",event_date:"2027-01-15",level:1,department:"Student Life",needs_purchase:1,status:"planning",site_event_id:"public.event-id",notes:"private notes",lead_member_id:12,access_token:"secret"};
const input=workflowNotionInput("notion_event",event);
const env:WorkflowNotionEnv={WORKFLOW_NOTION_WRITE_ENABLED:"true",WORKFLOW_NOTION_EVENTS_SOURCE:source,WORKFLOW_NOTION_TASKS_SOURCE:tid,WORKFLOW_NOTION_WEBSITE_SOURCE:sid,WORKFLOW_NOTION_TOKEN:"dedicated-test",NOTION_WRITE_TOKEN:"different-token"};
const noFetch:typeof fetch=async()=>{assert.fail("Unexpected provider call");};
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers:{"content-type":"application/json"}});
test("preview and unconfirmed requests cannot access provider; only allowlisted fields leave projection",async()=>{
  const p=previewWorkflowSync(input);
  assert.equal(p.key,`event:${eid}`);
  assert.equal(p.revision,1);
  assert.equal(JSON.parse(p.snapshot).needs_purchase,true);
  for(const key of ["notes","lead_member_id","access_token"]) assert.ok(!(key in JSON.parse(p.snapshot)));
  assert.equal((await pushWorkflowNotion(env,input,{fetcher:noFetch})).status,"preview");
  assert.equal((await pushWorkflowNotion({...env,WORKFLOW_NOTION_WRITE_ENABLED:"false"},input,{confirmed:true,fetcher:noFetch})).status,"preview");
  assert.equal((await pushWorkflowNotion({...env,WORKFLOW_NOTION_EVENTS_SOURCE:undefined},input,{confirmed:true,fetcher:noFetch})).status,"not_configured");
});
test("unsafe/malformed event payloads fail before provider, archives are non-destructive snapshots",()=>{
  for(const bad of [{event_uuid:"not-id"},{workflow_revision:0},{event_date:"2027-02-31"},{status:"bogus"},{needs_purchase:true},{level:4}])
    assert.throws(()=>previewWorkflowSync(workflowNotionInput("notion_event",{...event,...bad})));
  assert.equal(JSON.parse(previewWorkflowSync(workflowNotionInput("notion_event",event,"archive")).snapshot).status,"archived");
  const task=previewWorkflowSync(workflowNotionInput("notion_task",{event_uuid:eid,workflow_revision:1,key:"swarm.example",title:"Task",department:"Finance",due:"2027-01-01",status:"doing",owner_email:"private@drexel.edu"}));
  assert.equal(JSON.parse(task.snapshot).status,"doing");
  assert.ok(!task.snapshot.includes("private@drexel.edu"));
});
test("website history requires approval and immutable revision; no query credentials or private fields",()=>{
  const revision={public_approved:true,document_id:"public-id",revision_id:"rev-id",title:"Page",public_url:"https://example.org/page",public_text:"Approved public text",draft_notes:"private"};
  const p=previewWorkflowSync(workflowNotionInput("notion_website",revision));
  assert.equal(p.key,"website:public-id:rev-id");
  assert.ok(!p.snapshot.includes("private"));
  assert.throws(()=>previewWorkflowSync(workflowNotionInput("notion_website",{...revision,public_approved:false})));
  assert.throws(()=>previewWorkflowSync(workflowNotionInput("notion_website",{...revision,public_url:"https://example.org/page?token=secret"})));
  assert.throws(()=>previewWorkflowSync(workflowNotionInput("notion_website",revision,"archive")));
});
test("dedicated connection is required, preventing reuse of roster or docs token/source",async()=>{
  for(const other of [
    {WORKFLOW_NOTION_TOKEN:env.NOTION_WRITE_TOKEN},
    {NOTION_TOKEN:env.WORKFLOW_NOTION_TOKEN},
    {NOTION_DOCS_SOURCE:source},
    {WORKFLOW_NOTION_TASKS_SOURCE:source},
  ]) assert.equal((await pushWorkflowNotion({...env,...other},input,{confirmed:true,fetcher:noFetch})).status,"not_configured");
});
type Prop = {title?:unknown[];rich_text?:unknown[];number?:number;type?:string};
function emulateNotion() {
  let stored: {id:string;properties:Record<string,Prop>}|undefined;
  const calls:{url:string;method:string;body:Record<string,unknown>}[]=[];
  const fetcher:typeof fetch=async (url,init)=>{
    const u=String(url), method=init?.method??"", body=JSON.parse(String(init?.body));
    assert.ok(u.startsWith("https://api.notion.com/v1/"));
    const headers=new Headers(init?.headers);
    assert.equal(headers.get("authorization"),"Bearer dedicated-test");
    assert.equal(init?.redirect,"manual");
    assert.ok(init?.signal);
    calls.push({url:u,method,body});
    if(u.endsWith("/query")) return json({results:stored?[stored]:[],has_more:false,next_cursor:null});
    assert.ok(method==="POST"||method==="PATCH");
    const properties=body.properties as Record<string,Prop>;
    for (const prop of Object.values(properties)) {
      prop.type=prop.title!==undefined?"title":prop.rich_text!==undefined?"rich_text":"number";
    }
    stored={id:pid,properties};
    return json(stored);
  };
  return {fetcher,calls, get row(){return stored;}};
}
test("stable Portal ID, create once, revision update, stale reject, same revision conflict, manual edits detected",async()=>{
  const mock=emulateNotion(), opts={confirmed:true,fetcher:mock.fetcher};
  const push=(payload:typeof event)=>pushWorkflowNotion(env,workflowNotionInput("notion_event",payload),opts);
  assert.equal((await push(event)).status,"synced");
  assert.equal(mock.calls[0].body.page_size,2);
  assert.deepEqual(mock.calls[0].body.filter,{property:"Portal ID",rich_text:{equals:`event:${eid}`}});
  assert.equal(mock.calls[1].method,"POST");
  assert.equal((await push(event)).status,"unchanged");
  assert.equal((await push({...event,title:"Same revision different title"})).status,"conflict");
  assert.equal((await push({...event,workflow_revision:2,title:"New title"})).status,"synced");
  assert.equal(mock.calls.at(-1)!.method,"PATCH");
  assert.equal((await push(event)).status,"stale");
  mock.row!.properties["Portal Snapshot"].rich_text = [{type:"text",text:{content:"edited"}}];
  assert.equal((await push({...event,workflow_revision:3})).status,"conflict");
  assert.equal(mock.calls.filter(c=>c.method==="PATCH").length,1);
});
test("partial, duplicate, malformed provider response, and uncertain creates are safe",async()=>{
  for(const result of [
    {results:[],has_more:true},
    {results:[{id:pid},{id:pid}],has_more:false},
    {results:[{id:pid,properties:{"Name":{type:"title",title:[null]}}}],has_more:false},
  ]) {
    let count=0;
    const fetcher:typeof fetch=async()=>{count++;return json(result);};
    assert.equal((await pushWorkflowNotion(env,input,{confirmed:true,fetcher})).status,"conflict");
    assert.equal(count,1);
  }
  let count=0;
  const fetcher:typeof fetch=async()=>count++===0?json({results:[],has_more:false}):json({error:"unavailable"},503);
  assert.equal((await pushWorkflowNotion(env,input,{confirmed:true,fetcher})).status,"conflict");
  assert.equal(count,2);
  const limited:typeof fetch=async()=>new Response("",{status:429,headers:{"retry-after":"8"}});
  const result=await pushWorkflowNotion(env,input,{confirmed:true,fetcher:limited});
  assert.equal(result.status,"retry");
  assert.equal(result.retryAfterSeconds,8);
});
test("redirect on Notion lookup stops before any write and is never followed",async()=>{
 let calls=0;
 const redirect:typeof fetch=async(_url,init)=>{
  calls++; assert.equal(init?.redirect,"manual");
  return new Response(null,{status:307,headers:{location:"https://untrusted.example"}});
 };
 assert.equal((await pushWorkflowNotion(env,input,{confirmed:true,fetcher:redirect})).status,"failed");
 assert.equal(calls,1);
});

test("request status mirror omits contact, message, funding and all user-entered text",async()=>{
  const req=workflowNotionInput("notion_request",{reference:"GSA-00008",kind:"feedback",status:"new",revision:1,details:"private",contact_email:"student@example.invalid",event_title:"private title",funding_requested_cents:123});
  const p=previewWorkflowSync(req);
  assert.deepEqual(JSON.parse(p.snapshot),{reference:"GSA-00008",kind:"feedback",status:"new",revision:1});
  assert.equal(p.key,"request:GSA-00008");
  assert.equal((await pushWorkflowNotion(env,req,{confirmed:true,fetcher:noFetch})).status,"preview");
  assert.equal((await pushWorkflowNotion({...env,WORKFLOW_REQUEST_SYNC_ENABLED:"true",WORKFLOW_NOTION_REQUESTS_SOURCE:source},req,{confirmed:true,fetcher:noFetch})).status,"not_configured");
  const mock=emulateNotion(), e={...env,WORKFLOW_REQUEST_SYNC_ENABLED:"true",WORKFLOW_NOTION_REQUESTS_SOURCE:"f".repeat(32)};
  assert.equal((await pushWorkflowNotion(e,req,{confirmed:true,fetcher:mock.fetcher})).status,"synced");
  const update=workflowNotionInput("notion_request",{reference:"GSA-00008",kind:"feedback",status:"done",revision:2});
  assert.equal((await pushWorkflowNotion(e,update,{confirmed:true,fetcher:mock.fetcher})).status,"synced");
  assert.equal(mock.calls.filter(c=>c.method==="PATCH").length,1);
  assert.doesNotMatch(JSON.stringify(mock.calls),/private|student@example.invalid/);
});
