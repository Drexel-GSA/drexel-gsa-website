import {test} from "node:test";
import assert from "node:assert/strict";
import {verifyNotion,verifySanity,verifyWorkflowConnections} from "../workflow-health.ts";
import type {Env} from "../types.ts";
const source="a".repeat(32);
const env:Env={WORKFLOW_NOTION_TOKEN:"dedicated-secret",WORKFLOW_NOTION_EVENTS_SOURCE:source,SANITY_PROJECT_ID:"abc1",SANITY_WRITE_TOKEN:"sanity-secret",SANITY_DATASET:"production"};
const properties=Object.fromEntries(Object.entries({Name:"title","Portal ID":"rich_text","Portal Revision":"number","Portal Snapshot":"rich_text","Portal Digest":"rich_text"}).map(([k,type])=>[k,{type}]));
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
const never:typeof fetch=async()=>{assert.fail("provider must not be called")};
test("missing and reused workflow configuration fails closed before provider calls",async()=>{
 assert.equal((await verifyNotion({},"notion_event",never)).state,"missing");
 assert.equal((await verifyNotion({...env,NOTION_TOKEN:env.WORKFLOW_NOTION_TOKEN},"notion_event",never)).state,"invalid");
 assert.equal((await verifySanity({SANITY_PROJECT_ID:"bad.example",SANITY_WRITE_TOKEN:"secret"},never)).state,"invalid");
});
test("read-only Notion schema and Sanity queries return safe diagnostics",async()=>{
 let calls=0;
 const fake:typeof fetch=async(url,init)=>{
  calls++;
  assert.equal(init?.method,undefined);
  assert.equal(init?.redirect,"manual");
  if(String(url).startsWith("https://api.notion.com/v1/data_sources/")) {
   assert.equal(new Headers(init?.headers).get("authorization"),"Bearer dedicated-secret");
   return response({object:"data_source",id:source,properties});
  }
  assert.match(String(url),/^https:\/\/abc1.api.sanity.io\//);
  assert.equal(new Headers(init?.headers).get("authorization"),"Bearer sanity-secret");
  return response({result:0,secret:"never expose"});
 };
 const result=await verifyWorkflowConnections(env,fake);
 assert.equal(result.notion.events.state,"verified");
 assert.equal(result.notion.tasks.state,"missing");
 assert.equal(result.sanity.state,"verified");
 assert.equal(calls,2);
 assert.doesNotMatch(JSON.stringify(result),/dedicated-secret|sanity-secret|never expose/);
});
test("schema mismatch, rejected credentials and provider timeouts are distinguished",async()=>{
 assert.equal((await verifyNotion(env,"notion_event",async()=>response({object:"data_source",id:source,properties:{}}))).state,"invalid");
 assert.equal((await verifyNotion(env,"notion_event",async()=>response({},403))).state,"denied");
 assert.equal((await verifySanity(env,async()=>{throw new Error("secret")})).state,"unreachable");
});
test("redirect responses fail the read-only checks and are never followed",async()=>{
 let calls=0;
 const redirect:typeof fetch=async(_url,init)=>{
  calls++; assert.equal(init?.redirect,"manual");
  return new Response(null,{status:302,headers:{location:"https://untrusted.example"}});
 };
 assert.equal((await verifyNotion(env,"notion_event",redirect)).state,"unreachable");
 assert.equal((await verifySanity(env,redirect)).state,"unreachable");
 assert.equal(calls,2);
});
