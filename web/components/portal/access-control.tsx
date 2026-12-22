"use client";

import { useState } from "react";
import { api } from "./api";
import { AccessRegister } from "./access";
import { Reconciliation } from "./reconciliation";
import { BackupControls } from "./backup-controls";
import { MemberPolicy, PolicyAudit, RoleDepartmentPermissions, type PolicyData } from "./access-policy-ui";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";

type Person = { id:number; email:string; name:string; role:string; active:boolean; superAdmin:boolean; pages:string[]; editable:string[]; denied:string[] };
type Tab = "global" | "roles" | "departments" | "members" | "audit";
const tabs: { key: Tab; label: string }[] = [{key:"global",label:"Global features"},{key:"roles",label:"Role permissions"},{key:"departments",label:"Department permissions"},{key:"members",label:"Member permissions"},{key:"audit",label:"Audit log"}];
type Data = { superAdmin:boolean; pages:Record<string,string>; features:Record<string,string>; flags:Record<string,boolean>; signIn?:{cloudflare:boolean;accessIncomplete:boolean;notionConfigured:boolean;notion:boolean}; members:Person[] };
const descriptions: Record<string,string> = {
  EVENT_SWARM_ENABLED:"Enables shared event planning, task proposals and reviewed departmental assignments. Apply migration 0020 first.",
  EVENT_SWARM_AI_ENABLED:"Allows bounded specialist AI calls using the event snapshot. When off, planning uses deterministic templates; no AI calls are made.",
  ADVANCED_PORTAL_ENABLED:"Enables the additional tools inside their corresponding portal sections; existing features stay available.",
  ADVANCED_NOTION_ENABLED:"Allows advanced calendar and document integrations if separate Notion credentials are configured.",
  ADVANCED_AWARDS_ENABLED:"Allows award management when the advanced pilot is enabled.",
  ADVANCED_APPLICATIONS_ENABLED:"Locked until the student application privacy review is complete.",
  ADVANCED_RECEIPTS_ENABLED:"Locked until secure receipt handling is implemented.",
};
function Switch({label,on,disabled,change}:{label:string;on:boolean;disabled:boolean;change:()=>void}) {
  return <button type="button" role="switch" aria-label={label} aria-checked={on} disabled={disabled} onClick={change}
    className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-2 font-semibold text-sm disabled:opacity-50">
    <span>{on?"On":"Off"}</span><span aria-hidden="true" className={`relative h-7 w-12 rounded-full transition-colors ${on?"bg-drexel-navy":"bg-slate-400"}`}><span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${on?"left-6":"left-1"}`}/></span>
  </button>;
}
export function AccessControl({refresh}:{refresh:()=>void}) {
  const loaded=useLoad(()=>api<Data>("/access-control"));
  const policy=useLoad(()=>api<PolicyData>("/access-control/policy"));
  const act=useAction();
  const [tab,setTab]=useState<Tab|null>(null);
  const [selected,setSelected]=useState(0);
  const [saved,setSaved]=useState(false);
  const [modeConfirm,setModeConfirm]=useState(false);
  const d=loaded.data;
  const person=d?.members.find(m=>m.id===selected) ?? d?.members.find(m=>m.active);
  const activeTab=tab??(d?.superAdmin?"global":"members");
  const p=policy.data;
  const policyPerson=p?.members.find(m=>m.id===person?.id);
  const reload=()=>{loaded.reload();policy.reload();};
  const save=(body:unknown,path="/access-control")=>{setSaved(false);void act.run(()=>api(path,{method:"PATCH",body}),()=>{reload();refresh();setSaved(true);setModeConfirm(false);});};
  const savePolicy=(body:unknown)=>save(body,"/access-control/policy");
  if(!d) return <Notice>{loaded.error??"Loading access control…"}</Notice>;
  return <div className="space-y-6">
    <nav aria-label="Access control sections" className="flex flex-wrap gap-2">{tabs.map(t=><Button key={t.key} variant={activeTab===t.key?"primary":"quiet"} aria-current={activeTab===t.key?"page":undefined} onClick={()=>{setTab(t.key);setSaved(false);act.clear();setModeConfirm(false);}}>{t.label}</Button>)}</nav>
    {(loaded.error||act.error)&&<Notice>{act.error??loaded.error}</Notice>}
    {saved&&<Notice kind="ok">Access settings saved.</Notice>}
    {activeTab==="global"&&d.signIn&&<Panel title="Sign-in & identity providers">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-4"><h3 className="font-semibold text-drexel-navy">Cloudflare Access</h3><p className="mt-2 text-sm text-slate-700">{d.signIn.accessIncomplete?"Incomplete configuration":d.signIn.cloudflare?"Configured — verified JWT":"Not configured for this deployment"}</p><a href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-drexel-blue underline">Manage in Cloudflare</a></div>
        <div className="rounded-2xl bg-white p-4"><h3 className="font-semibold text-drexel-navy">Notion sign-in</h3><p className="mt-2 text-sm text-slate-700">{d.signIn.notion?"Enabled — verified workspace and roster":d.signIn.notionConfigured?"Configured; Cloudflare policy takes precedence":"Not configured"}</p><a href="https://www.notion.so/my-integrations" target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-drexel-blue underline">Manage in Notion</a></div>
      </div><p className="mt-3 text-sm text-slate-600">Both providers use the same board roster and portal permissions. Provider settings and credentials remain in Cloudflare and Notion. The Notion import/sync connection is separate from Notion sign-in.</p>
    </Panel>}
    {activeTab==="global"&&d.superAdmin&&<><WorkflowConnections/><Reconciliation/><BackupControls/></>}
    {activeTab==="global"&&<Panel title="Global feature switches" actions={<Button variant="quiet" onClick={reload}>Refresh</Button>}>
      {p&&<div className="mb-5 rounded-2xl border border-slate-300 bg-white p-4">
        <div className="flex items-center justify-between gap-4"><div><p className="font-semibold text-drexel-navy">Organizational permissions</p><p className="text-sm text-slate-600">{p.enabled?"Enforced: role, department and member rules apply.":"Preview: existing access policy remains active."} Only a bootstrap super admin can change this.</p></div><Switch label="Organizational permissions" on={p.enabled} disabled={act.busy||!p.superAdmin} change={()=>p.enabled?savePolicy({kind:"enabled",enabled:false}):setModeConfirm(true)}/></div>
        {modeConfirm&&<div className="mt-4 space-y-3 rounded-xl bg-amber-50 p-3"><p className="text-sm text-amber-950">Enabling may restrict current board members’ access. Review below and test your department rules before enabling. The protected super admin retains access.</p>
        {p.preflight&&<div className="max-h-72 overflow-auto border rounded-lg p-2"><h4 className="font-semibold text-sm">Current roster impact (page visibility and record scope)</h4><ul className="divide-y">{p.preflight.map(m=><li key={m.id} className="py-2 text-sm"><p className="font-semibold">{m.name} · {m.position.replaceAll("_"," ")}</p><p>Retains {m.retained} pages. {m.lost.length?`Loses: ${m.lost.map(key=>p.pages[key]??key).join(", ")}.`:"No pages lost."}</p>{m.scopeLimited.length>0&&<p>Scoped: {m.scopeLimited.map(key=>p.pages[key]??key).join(", ")}</p>}</li>)}</ul></div>}<div className="flex flex-wrap gap-2"><Button disabled={act.busy} onClick={()=>savePolicy({kind:"enabled",enabled:true})}>Enable enforcement</Button><Button variant="quiet" disabled={act.busy} onClick={()=>setModeConfirm(false)}>Cancel</Button></div></div>}
      </div>}
      {!p&&<Notice>{policy.error??"Loading organizational policy…"}</Notice>}
      <p className="mb-4 text-sm text-slate-600">Only accounts listed in BOOTSTRAP_ADMINS can change these switches. Changes apply to the next API request without a deployment.</p>
      <ul className="divide-y divide-slate-200">{Object.entries(d.features).map(([key,label])=>{
        const locked=key==="ADVANCED_APPLICATIONS_ENABLED"||key==="ADVANCED_RECEIPTS_ENABLED";
        return <li key={key} className="flex items-center justify-between gap-4 py-3"><div><p className="font-semibold text-drexel-navy">{label}{locked?" · Locked":""}</p><p className="text-sm text-slate-600">{descriptions[key]}</p></div><Switch label={label} on={!!d.flags[key]} disabled={act.busy||locked||!d.superAdmin} change={()=>save({kind:"feature",feature:key,enabled:!d.flags[key]})}/></li>;
      })}</ul>
    </Panel>}
    {activeTab==="roles"&&(p?<RoleDepartmentPermissions key="roles" data={p} kind="role" busy={act.busy} save={savePolicy}/>:<Notice>{policy.error??"Loading role permissions…"}</Notice>)}
    {activeTab==="departments"&&(p?<RoleDepartmentPermissions key="departments" data={p} kind="department" busy={act.busy} save={savePolicy}/>:<Notice>{policy.error??"Loading department permissions…"}</Notice>)}
    {activeTab==="audit"&&(p?<PolicyAudit data={p} reload={policy.reload}/>:<Notice>{policy.error??"Loading audit log…"}</Notice>)}
    {activeTab==="members"&&<>
    <Panel title="Member page access" actions={<Button variant="quiet" onClick={reload}>Refresh</Button>}>
      <p className="mb-4 text-sm text-slate-600">Choose a board member to see their page access. Turning a page off hides it and blocks its API. Turning it on only removes the page restriction; global switches, role templates and other authorization rules still apply. Home is always available.</p>
      <Field label="Board member"><select className={inputCls} value={person?.id??""} onChange={e=>{setSelected(Number(e.target.value));setSaved(false);}}>
        {d.members.map(m=><option key={m.id} value={m.id}>{m.name} · {m.superAdmin?"Super admin":m.role}{!m.active?" (inactive)":""}</option>)}
      </select></Field>
      {person&&<>
        <p className="mt-3 text-sm text-slate-600">{person.email} · {person.superAdmin?"Protected super admin":person.role==="admin"?"Admin":"Board member"}</p>
        <p className="my-3 text-sm text-slate-600">{person.superAdmin?"The default admin cannot be locked out.":!person.active?"Inactive members cannot sign in.":!d.superAdmin&&person.role==="admin"?"Only the super admin can manage admin permissions.":"Access remains subject to global switches and the member’s role."}</p>
        {Object.entries(d.pages).map(([key,label])=>{
          const child=key.startsWith("advanced-");
          const on=person.pages.includes(key);
          const blocked=child&&!person.pages.includes("advanced");
          const globalOff=key.startsWith("advanced")&&(!d.flags.ADVANCED_PORTAL_ENABLED||(key==="advanced-awards"&&!d.flags.ADVANCED_AWARDS_ENABLED));
          return <div key={key} className={`flex items-center justify-between gap-3 border-t border-slate-200 py-2 ${child?"pl-5":""}`}><div><span className="font-semibold text-drexel-navy">{label}</span>{globalOff&&<span className="ml-2 text-xs text-slate-600">Globally off</span>}{blocked&&<span className="ml-2 text-xs text-slate-600">Parent off</span>}</div><Switch label={`${person.name}: ${label}`} on={on} disabled={act.busy||blocked||!person.editable.includes(key)} change={()=>save({kind:"page",member_id:person.id,page:key,enabled:!on})}/></div>;
        })}
      </>}
    </Panel>
    {person&&d.superAdmin&&<Panel title="External access register"><p className="mb-4 text-sm text-slate-600">Track the selected member’s Cloudflare, Notion and other system grants together. These are records of access; actual grants and revocations must be made in the external system.</p><AccessRegister person={person} admin={true}/></Panel>}
    {p&&policyPerson?<MemberPolicy key={JSON.stringify([policyPerson.id,policyPerson.assignedPosition])} data={p} person={policyPerson} busy={act.busy} save={savePolicy}/>:!p?<Notice>{policy.error??"Loading organizational position and exceptions…"}</Notice>:null}
    </>}
  </div>;
}

type ConnectionCheck = {state:string;detail:string};
type WorkflowStatus = {inboundEnabled:boolean;proposals:{id:number;target:string;event_uuid:string;record_key:string;revision:number;patch:string;created_at:string;event_title:string|null;event_status:string|null;current_date:string|null;task_title:string|null;task_status:string|null;current_revision:number|null}[];scheduler:{state:string;started_at:string|null;finished_at:string|null;detail:string|null}|null;drafts:{id:number;title:string;event_date:string;revision:number}[];draftEnabled:boolean;archiveEnabled:boolean;requestEnabled:boolean;scan:{scanned_at:string|null;last_error:string|null}|null;counts:{target:string;state:string;count:number}[];notion:{events:boolean;tasks:boolean;website:boolean;requests:boolean};ai:boolean;sanity:boolean;delivery:string;checks:null|{notion:{events:ConnectionCheck;tasks:ConnectionCheck;website:ConnectionCheck;requests:ConnectionCheck};sanity:ConnectionCheck;ai:ConnectionCheck}};
function WorkflowConnections() {
  const {data,error,reload}=useLoad(()=>api<WorkflowStatus>("/access-control/workflow"));
  const act=useAction();
  const [checked,setChecked]=useState<WorkflowStatus|null>(null);
  const [confirm,setConfirm]=useState<"batch"|number|null>(null);
  const [deliveryMessage,setDeliveryMessage]=useState("");
  const [inboundConfirm,setInboundConfirm]=useState<{id:number;action:"apply"|"dismiss";revision:number;patch:string}|null>(null);
  const verify=()=>{setChecked(null);void act.run(async()=>{setChecked(await api<WorkflowStatus>("/access-control/workflow?verify=1"));});};
  const send=()=>{const selection=confirm;setConfirm(null);setDeliveryMessage("");void act.run(async()=>{const r=await api<{state:string;detail?:string;details?:string[]}>("/access-control/workflow",{method:"POST",body:selection==="batch"?{action:"sync-batch",confirmed:true}:{action:"create-sanity-draft",id:selection,confirmed:true}});setDeliveryMessage(r.detail??r.details?.join(" ")??r.state);reload();});};
  const checks=checked?.checks;
  const cards = data ? [
    {name:"Cloudflare AI", ready:data.ai, check:checks?.ai},
    {name:"Sanity CMS", ready:data.sanity, check:checks?.sanity},
    {name:"GSA HQ Events", ready:data.notion.events, check:checks?.notion.events},
    {name:"GSA HQ Tasks", ready:data.notion.tasks, check:checks?.notion.tasks},
    {name:"GSA HQ Website Archive", ready:data.notion.website, check:checks?.notion.website},
    {name:"GSA HQ Requests (private status mirror)", ready:data.notion.requests, check:checks?.notion.requests},
  ] : [];
  return <Panel title="Workflow connections & sync" actions={<div className="flex flex-wrap gap-2"><Button variant="quiet" disabled={act.busy} onClick={()=>{setChecked(null);reload();}}>Refresh queue</Button><Button disabled={act.busy} onClick={verify}>{act.busy?"Working…":"Verify connections"}</Button></div>}>
    <p className="text-sm text-slate-700">Cloudflare D1 is the event and task authority. Verify connections without changing external records.</p>
    {(error||act.error)&&<Notice>{act.error??error}</Notice>}
    {data&&<div className="mt-3 space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {cards.map(({name,ready,check})=><div key={name} className="rounded-lg border border-slate-200 bg-white p-3"><p className="font-semibold text-drexel-navy">{name}</p><p className={check?.state==="verified"?"text-sm font-semibold text-emerald-800":"text-sm text-slate-600"}>{check?({verified:"Read verified",configured:"Binding present",missing:"Not configured",invalid:"Configuration needs attention",denied:"Access denied",unreachable:"Provider unavailable"}[check.state]??check.state):(ready?"Configuration present — not verified":"Not configured")}</p>{check&&<p className="mt-1 text-xs text-slate-600">{check.detail}</p>}</div>)}
      </div>
      <div className="flex flex-wrap gap-3 text-sm"><a className="font-semibold underline" href="https://www.notion.so/my-integrations" target="_blank" rel="noreferrer">Manage Notion connections</a><a className="font-semibold underline" href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer">Manage Cloudflare variables</a></div>
      {data.counts.length?<ul className="divide-y divide-slate-200">{data.counts.map(row=><li key={row.target+row.state} className="flex justify-between gap-3 py-2 text-sm"><span>{row.target.replaceAll("_"," ")} · {row.target==="sanity_draft"&&row.state==="pending"?"held for editorial review":row.state}</span><strong>{row.count}</strong></li>)}</ul>:<p className="text-sm text-slate-600">No queued workflow changes.</p>}
      <p className="text-sm text-slate-700">{data.delivery==="manual-notion"?"Notion delivery is enabled for event and task snapshots.":"Notion delivery is disabled. Set WORKFLOW_NOTION_WRITE_ENABLED=true only after verifying dedicated HQ sources."} Published website archive: {data.archiveEnabled?"enabled":"disabled"}. Request status mirror: {data.requestEnabled?"enabled":"disabled"}. Scheduled sync requires the separate Workflow Worker.</p>
      {data.delivery==="manual-notion"&&<Button disabled={act.busy} onClick={()=>setConfirm("batch")}>Run synchronization batch</Button>}
      {data.scan?.scanned_at&&<p className="text-xs text-slate-600">Last website scan: {data.scan.scanned_at}</p>}{data.scan?.last_error&&<Notice>{data.scan.last_error}</Notice>}
      <div className="rounded-lg border border-slate-200 p-3 space-y-2">
        <h3 className="font-semibold">Scheduled synchronization</h3>
        <p className="text-sm">{data.scheduler?.state==="never"?"No scheduled run recorded.":`Last state: ${data.scheduler?.state ?? "Unknown"} · ${data.scheduler?.finished_at ?? data.scheduler?.started_at ?? ""}`}</p>
        {data.scheduler?.detail&&<p className="text-sm text-slate-600">{data.scheduler.detail}</p>}
      </div>
      <div className="rounded-lg border border-slate-200 p-3 space-y-2">
        <h3 className="font-semibold">Notion change requests ({data.proposals.length})</h3>
        <p className="text-sm">Notion edits are proposals, not automatic approvals. Only event titles/dates and task status may be accepted. A changed portal revision makes the proposal stale.</p>
        {data.inboundEnabled?<Button disabled={act.busy} onClick={()=>void act.run(async()=>{const r=await api<{added:number;rejected:number}>("/access-control/workflow",{method:"POST",body:{action:"scan-inbound",confirmed:true}});setDeliveryMessage(`${r.added} queued, ${r.rejected} rejected.`);reload();})}>Scan Notion proposals</Button>:<p className="text-sm">Inbound review is disabled in Cloudflare.</p>}
        {data.proposals.map(p=><div key={p.id} className="rounded-md border p-3 space-y-2"><p className="text-sm font-semibold">{p.event_title??"Missing event"}{p.task_title?" · "+p.task_title:""} · revision {p.revision}</p><p className="text-sm">Current: {p.target==="notion_event"?p.current_date:p.task_status} · {p.current_revision===p.revision?"Matching revision":"Stale revision"}</p><p className="break-all text-xs">{p.event_uuid} {p.record_key}</p><p className="break-words text-sm">{Object.entries(JSON.parse(p.patch) as Record<string,string>).map(([key,val])=>`${key.replaceAll("_"," ")}: ${val}`).join(" · ")}</p><div className="flex flex-wrap gap-2">{(["apply","dismiss"] as const).map(d=><Button key={d} variant={d==="dismiss"?"quiet":undefined} disabled={act.busy||!data.inboundEnabled||(d==="apply"&&(p.current_revision!==p.revision||p.event_status!=="planning"))} onClick={()=>setInboundConfirm({id:p.id,action:d,revision:p.revision,patch:p.patch})}>{d==="apply"?"Approve and apply":"Dismiss"}</Button>)}</div>
          {inboundConfirm?.id===p.id&&<div role="group" aria-label="Confirm Notion proposal" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm">{inboundConfirm.action==="apply"?"Apply":"Dismiss"} this exact Notion proposal? {p.event_title??"Missing event"}{p.task_title?" · "+p.task_title:""} · revision {p.revision}.</p>
            <div className="flex flex-wrap gap-2"><Button disabled={act.busy||!data.inboundEnabled||inboundConfirm.revision!==p.revision||inboundConfirm.patch!==p.patch||(inboundConfirm.action==="apply"&&(p.current_revision!==p.revision||p.event_status!=="planning"))} onClick={()=>{const selection=inboundConfirm;setInboundConfirm(null);void act.run(async()=>{const r=await api<{state:string}>("/access-control/workflow",{method:"POST",body:{action:selection.action+"-inbound",id:selection.id,confirmed:true}});setDeliveryMessage("Proposal: "+r.state);reload();});}}>Confirm {inboundConfirm.action==="apply"?"apply":"dismiss"}</Button><Button variant="quiet" onClick={()=>setInboundConfirm(null)}>Cancel</Button></div>
          </div>}
        </div>)}
      </div>
      {data.draftEnabled&&<div className="space-y-2"><h3 className="font-semibold">Approve a website draft</h3><p className="text-sm">Only the title will be copied to Sanity after approval. Existing published content is never edited by sync.</p>{data.drafts.length===0?<p className="text-sm">No current unlinked candidates.</p>:data.drafts.map(d=><div key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2"><span>{d.title} · {d.event_date}</span><Button disabled={act.busy} onClick={()=>setConfirm(d.id)}>Approve draft title</Button></div>)}</div>}
      {confirm!==null&&<div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3"><p className="text-sm">{confirm==="batch"?"Send a bounded batch of event, task, enabled request status and public website archive snapshots to private Notion?":"Send this approved title to a draft in the public Sanity dataset? No internal details or event time will be copied. Publication requires the Website review process."}</p><div className="flex gap-2"><Button disabled={act.busy} onClick={send}>Confirm delivery</Button><Button variant="quiet" onClick={()=>setConfirm(null)}>Cancel</Button></div></div>}
      {deliveryMessage&&<Notice>{deliveryMessage}</Notice>}
    </div>}
  </Panel>;
}
