// Dedicated cron Worker: no internet-facing write route. Binds the same D1 database as Pages.
import { runWorkflowBatch } from "../workflow-engine.ts";
import type { Env } from "../types.ts";
export default {
  fetch(){return new Response("Not found",{status:404});},
  async scheduled(_event:unknown, env:Env) {
    if(env.WORKFLOW_AUTO_SYNC_ENABLED!=="true" || !env.DB) return;
    await runWorkflowBatch(env.DB,env,"workflow-scheduler@system.invalid");
  },
};
