/** A bounded batch shared by the Pages admin and the scheduled Worker. */
import { deliverNextNotion } from "./workflow-delivery.ts";
import { scanPublishedWebsite } from "./workflow-archive.ts";
import { workflowNotionConfig } from "./workflow-sync.ts";
import { scanInbound } from "./workflow-inbound.ts";
import type { Env,D1Database } from "./types.ts";
export async function runWorkflowBatch(db:D1Database,env:Env,actor:string,fetcher:typeof fetch=fetch) {
  if(env.WORKFLOW_NOTION_WRITE_ENABLED!=="true") return {state:"disabled",details:[]};
  const details:string[]=[];
  if(workflowNotionConfig(env,"notion_event") || workflowNotionConfig(env,"notion_task")) {
    for(let i=0;i<3;i++) {
      const result=await deliverNextNotion(db,env,actor,fetcher);
      details.push("Event/task: "+result.detail);
      if(result.state==="idle") break;
    }
  }
  if(env.WORKFLOW_WEBSITE_ARCHIVE_ENABLED==="true" && workflowNotionConfig(env,"notion_website")) {
    const scan=await scanPublishedWebsite(db,env,fetcher);
    details.push("Website scan: "+scan.state);
    for(let i=0;i<2;i++){
      const result=await deliverNextNotion(db,env,actor,fetcher,"website");
      details.push("Website: "+result.detail);
      if(result.state==="idle") break;
    }
  }
  if(env.WORKFLOW_REQUEST_SYNC_ENABLED==="true" && workflowNotionConfig(env,"notion_request")) {
    for(let i=0;i<3;i++){
      const result=await deliverNextNotion(db,env,actor,fetcher,"requests");
      details.push("Request: "+result.detail);
      if(result.state==="idle") break;
    }
  }
  if(env.WORKFLOW_INBOUND_REVIEW_ENABLED==="true"){
    try{const r=await scanInbound(db,env,fetcher);details.push(`HQ proposals: ${r.added} queued, ${r.rejected} rejected; approval required.`);}
    catch{details.push("HQ proposal scan failed; check separate request properties and provider configuration.");}
  }
  return {state:"complete",details};
}
