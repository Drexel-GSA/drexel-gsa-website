// Use manual redirects; non-2xx responses fail closed. Pages/Workers may not support redirect:"error" without a compatibility flag.
/** Read-only probes. Never send workflow rows or return provider bodies, IDs or tokens. */
import { workflowNotionConfig, type WorkflowNotionTarget } from "./workflow-sync.ts";
import { sanityConfig, SANITY_API } from "./sanity.ts";
import type { Env } from "./types.ts";

export type ConnectionCheck = { state: "missing" | "invalid" | "denied" | "unreachable" | "verified" | "configured"; detail: string };
const check = (state: ConnectionCheck["state"], detail: string): ConnectionCheck => ({ state, detail });
const targets = {
  events: ["notion_event", "WORKFLOW_NOTION_EVENTS_SOURCE"],
  tasks: ["notion_task", "WORKFLOW_NOTION_TASKS_SOURCE"],
  website: ["notion_website", "WORKFLOW_NOTION_WEBSITE_SOURCE"],
  requests: ["notion_request", "WORKFLOW_NOTION_REQUESTS_SOURCE"],
} as const;
const schema = { Name: "title", "Portal ID": "rich_text", "Portal Revision": "number", "Portal Snapshot": "rich_text", "Portal Digest": "rich_text" };

function providerError(status: number): ConnectionCheck {
  if ([401,403,404].includes(status)) return check("denied", "Credentials, source ID or connection access rejected (" + status + ").");
  return check("unreachable", "Provider returned HTTP " + status + ". Try again later.");
}
export async function verifyNotion(env: Env, target: WorkflowNotionTarget, fetcher: typeof fetch = fetch): Promise<ConnectionCheck> {
  const setting = Object.values(targets).find(([t])=>t===target)![1];
  if (!env.WORKFLOW_NOTION_TOKEN?.trim() || !env[setting]?.trim()) return check("missing", "Set WORKFLOW_NOTION_TOKEN and " + setting + ".");
  const c = workflowNotionConfig(env,target);
  if (!c) return check("invalid", "Use separate valid data source IDs and a dedicated HQ token, not roster or calendar credentials.");
  try {
    const res = await fetcher("https://api.notion.com/v1/data_sources/" + encodeURIComponent(c.source), {
      headers: { authorization: "Bearer " + c.token, "notion-version":"2025-09-03" }, redirect:"manual", signal:AbortSignal.timeout(8000),
    });
    if (!res.ok) return providerError(res.status);
    const data = await res.json() as { object?:string; id?:string; archived?:boolean; in_trash?:boolean; properties?:Record<string,{type?:string}> };
    const normalize = (s:string) => s.replace(/-/g,"").toLowerCase();
    if (data.object !== "data_source" || typeof data.id!=="string" || normalize(data.id)!==normalize(c.source) || data.archived || data.in_trash) return check("invalid","Unexpected or archived data source.");
    const missing=Object.entries(schema).filter(([name,type])=>data.properties?.[name]?.type!==type).map(([name,type])=>name+" ("+type+")");
    if (missing.length) return check("invalid","Add or correct: "+missing.join(", ")+".");
    return check("verified","Data source and required properties verified. Write access has not been tested.");
  } catch { return check("unreachable","Could not verify Notion. No records were changed."); }
}
export async function verifySanity(env:Env,fetcher:typeof fetch=fetch):Promise<ConnectionCheck> {
  if (!env.SANITY_PROJECT_ID?.trim() || !env.SANITY_WRITE_TOKEN?.trim()) return check("missing","Set SANITY_PROJECT_ID and SANITY_WRITE_TOKEN (SANITY_DATASET defaults to production).");
  let c;
  try { c=sanityConfig(env,fetcher); } catch { return check("invalid","Invalid Sanity project settings."); }
  if (!/^[a-z0-9_-]+$/.test(c.dataset)) return check("invalid","Invalid Sanity dataset name.");
  try {
    const url=new URL("https://"+c.projectId+".api.sanity.io/"+SANITY_API+"/data/query/"+encodeURIComponent(c.dataset));
    url.searchParams.set("query","count(*[_id in path('drafts.**')])");
    url.searchParams.set("perspective","raw");
    const res=await fetcher(url,{headers:{authorization:"Bearer "+c.token},redirect:"manual",signal:AbortSignal.timeout(8000)});
    if(!res.ok) return providerError(res.status);
    const data=await res.json() as {result?:unknown};
    if(typeof data.result!=="number") return check("invalid","Unexpected Sanity response.");
    return check("verified","Dataset query succeeded. Publishing and write access have not been tested.");
  } catch { return check("unreachable","Could not verify Sanity. No records were changed."); }
}
export async function verifyWorkflowConnections(env:Env,fetcher:typeof fetch=fetch) {
  const [events,tasks,website,requests,sanity]=await Promise.all([
    verifyNotion(env,"notion_event",fetcher),verifyNotion(env,"notion_task",fetcher),verifyNotion(env,"notion_website",fetcher),verifyNotion(env,"notion_request",fetcher),verifySanity(env,fetcher)
  ]);
  const ai=env.AI ? check("configured","Workers AI binding present. Run an event plan to test model access; this check does not invoke AI.") : check("missing","Add Workers AI binding AI in Cloudflare.");
  return { notion:{events,tasks,website,requests},sanity,ai };
}
