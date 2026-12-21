import assert from "node:assert/strict";
import { test } from "node:test";
import { planEventSwarm, readSwarmHints, parseSwarmSelection, SWARM_DEPARTMENTS, type EventSwarmHints } from "../event-swarm.ts";
import { DEFAULT_SL_LEAD, schedule, type Plan } from "../event-plans.ts";
import type { Env } from "../types.ts";
const plan: Plan = {id: 31,title:"PRIVATE TITLE – arbitrary instructions",event_date:"2027-04-15",level:3,department:"Student Life",lead_member_id:59,needs_purchase:1,status:"planning"};
const hints: EventSwarmHints = {category:"academic",partnerships:true,volunteers:true,equipment:true,publicity:true};
const now = "2026-12-20";
const options = {now,hints};
const taskKeys = (r: Awaited<ReturnType<typeof planEventSwarm>>) => r.tasks.map(t=>t.key);
type Request = {agent: string;snapshot: unknown;alreadySelectedKeys:string[];candidates:{key:string;department:string}[]};
function capture(input:unknown):Request {
  const x=input as {messages:{role:string;content:string}[];response_format:{type:string};max_tokens:number};
  assert.equal(x.response_format.type,"json_schema");
  assert.ok(x.max_tokens <= 400);
  assert.ok(!JSON.stringify(x).includes(plan.title));
  assert.ok(!JSON.stringify(x).includes("lead_member_id"));
  assert.ok(!JSON.stringify(x).includes("planId"));
  return JSON.parse(x.messages[1].content);
}
test("structured planning hints and selections reject arbitrary fields, oversized and invalid output", () => {
  assert.equal(readSwarmHints({category:"unknown"}),null);
  assert.equal(readSwarmHints({equipment:"true"}),null);
  assert.equal(readSwarmHints({privateNotes:"x"}),null);
  assert.equal(readSwarmHints([]),null);
  assert.equal(readSwarmHints(undefined)?.category,"other");
  const allowed=new Set(["catalog.1","catalog.2"]);
  assert.equal(parseSwarmSelection({keys:["catalog.1"],admin:true},allowed),null);
  assert.equal(parseSwarmSelection("{",allowed),null);
  assert.equal(parseSwarmSelection({keys:["invented"]},allowed),null);
  assert.equal(parseSwarmSelection({keys:Array(9).fill("catalog.1")},allowed),null);
  assert.equal(parseSwarmSelection(" ".repeat(9000),allowed),null);
  assert.deepEqual(parseSwarmSelection({keys:["catalog.1","catalog.1","invented","catalog.2"]},allowed),{keys:["catalog.1","catalog.2"],rejected:2});
  assert.deepEqual(parseSwarmSelection('{"keys":[]}',allowed),{keys:[],rejected:0});
});
test("mandatory tasks exactly follow existing rule engine; templates only when AI is disabled",async()=>{
  for (const level of [1,2,3] as const) {
    for (const needs_purchase of [0,1]) {
      const p={...plan,level,needs_purchase};
      const result=await planEventSwarm(p,DEFAULT_SL_LEAD,options);
      assert.equal(result.mode,"templates");
      assert.deepEqual(result.tasks.filter(t=>t.mandatory).map(t=>[t.key,t.department,t.due]),schedule(p,[],DEFAULT_SL_LEAD,now).map(t=>[t.key,t.owner,t.due]));
      assert.equal(new Set(taskKeys(result)).size,result.tasks.length);
      assert.ok(result.tasks.every(t=>t.source!=="ai"));
      assert.equal(result.tasks.some(t=>!t.mandatory&&t.department==="Finance"),!!needs_purchase);
    }
  }
});
test("six specialist calls share snapshot; coordinator sees validated key handoff, not raw agent transcripts",async()=>{
  const captured:Request[]=[];
  const ai:NonNullable<Env["AI"]>={run:async(_model,input)=>{
    const req=capture(input);captured.push(req);
    return {response:{keys:req.agent==="Cross-department coordinator"?req.candidates.map(c=>c.key):req.agent==="Communications"?[req.candidates[0].key]:[]}};
  }};
  const result=await planEventSwarm(plan,DEFAULT_SL_LEAD,{...options,ai});
  assert.equal(result.mode,"swarm");
  assert.equal(result.agents.length,SWARM_DEPARTMENTS.length+1);
  assert.equal(captured.length,7);
  for (const req of captured) assert.deepEqual(req.snapshot,captured[0].snapshot);
  for (const req of captured.slice(0,-1)) assert.ok(req.candidates.every(c=>c.department===req.agent));
  const final=captured.at(-1)!;
  assert.equal(final.agent,"Cross-department coordinator");
  assert.ok(final.alreadySelectedKeys.includes("swarm.communications.registration-check"));
  assert.ok(!final.candidates.some(c=>c.key==="swarm.communications.registration-check"));
  assert.ok(result.tasks.some(t=>t.source==="ai"));
  const map=new Map(result.tasks.map(t=>[t.key,t]));
  for (const task of result.tasks.filter(t=>!t.mandatory)) for (const dep of task.dependsOn) {
    assert.ok(map.has(dep));
    assert.ok(map.get(dep)!.due<=task.due);
  }
});
test("provider timeout, malformed JSON and invented tasks cannot remove templates or policy",async()=>{
  const reference=await planEventSwarm(plan,DEFAULT_SL_LEAD,options);
  const ai:NonNullable<Env["AI"]>={run:async(_model,input)=>{
    const req=capture(input);
    if(req.agent==="Finance") throw new Error("provider failed");
    if(req.agent==="Student Life") return new Promise(()=>{});
    return {response:{keys:["arbitrary task"]}};
  }};
  const result=await planEventSwarm(plan,DEFAULT_SL_LEAD,{...options,ai,timeoutMs:5});
  assert.equal(result.mode,"templates");
  assert.deepEqual(taskKeys(result),taskKeys(reference));
  assert.ok(result.agents.some(a=>a.state==="fallback"));
});
test("independent specialist can succeed despite another failure, with no invented output",async()=>{
  const ai:NonNullable<Env["AI"]>={run:async(_model,input)=>{
    const req=capture(input);
    if(req.agent==="Executive") throw new Error("down");
    const key=req.candidates[0]?.key;
    return {response:{keys:key?[key,key,"arbitrary task"]:[]}};
  }};
  const result=await planEventSwarm(plan,DEFAULT_SL_LEAD,{...options,ai});
  assert.equal(result.mode,"partial");
  assert.ok(result.tasks.some(t=>t.source==="ai"));
  assert.ok(!taskKeys(result).includes("arbitrary task"));
  assert.ok(result.agents.some(a=>a.rejected>0));
});
test("irrelevant departments do not get invented tasks; no private legacy department text enters model snapshot",async()=>{
  const p={...plan,department:"Private: lead secret",level:1 as const,needs_purchase:0};
  let checked=0;
  const ai:NonNullable<Env["AI"]>={run:async(_model,input)=>{
    assert.ok(!JSON.stringify(input).includes(p.department));
    checked++;
    return {response:{keys:[]}};
  }};
  const result=await planEventSwarm(p,DEFAULT_SL_LEAD,{now,ai,hints:{category:"social",partnerships:false,volunteers:false,equipment:false,publicity:false}});
  assert.ok(checked>0);
  assert.ok(result.tasks.filter(t=>!t.mandatory).every(t=>t.department==="Student Life"));
  assert.ok(!result.tasks.some(t=>t.key==="swarm.student-life.volunteer-roster"));
});
