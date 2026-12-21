"use client";

import { useState } from "react";
import { api } from "./api";
import { AccessRegister } from "./access";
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
    {activeTab==="global"&&d.superAdmin&&<WorkflowConnections/>}
    {activeTab==="global"&&<Panel title="Global feature switches" actions={<Button variant="quiet" onClick={reload}>Refresh</Button>}>
      {p&&<div className="mb-5 rounded-2xl border border-slate-300 bg-white p-4">
        <div className="flex items-center justify-between gap-4"><div><p className="font-semibold text-drexel-navy">Organizational permissions</p><p className="text-sm text-slate-600">{p.enabled?"Enforced: role, department and member rules apply.":"Preview: existing access policy remains active."} Only a bootstrap super admin can change this.</p></div><Switch label="Organizational permissions" on={p.enabled} disabled={act.busy||!p.superAdmin} change={()=>p.enabled?savePolicy({kind:"enabled",enabled:false}):setModeConfirm(true)}/></div>
        {modeConfirm&&<div className="mt-4 space-y-3 rounded-xl bg-amber-50 p-3"><p className="text-sm text-amber-950">Enabling may restrict current board members’ access. Review their permissions and confirm only after testing your department rules. The protected super admin retains access.</p><div className="flex flex-wrap gap-2"><Button disabled={act.busy} onClick={()=>savePolicy({kind:"enabled",enabled:true})}>Enable enforcement</Button><Button variant="quiet" disabled={act.busy} onClick={()=>setModeConfirm(false)}>Cancel</Button></div></div>}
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
type WorkflowStatus = {counts:{target:string;state:string;count:number}[];notion:{events:boolean;tasks:boolean;website:boolean};ai:boolean;sanity:boolean;delivery:string;checks:null|{notion:{events:ConnectionCheck;tasks:ConnectionCheck;website:ConnectionCheck};sanity:ConnectionCheck;ai:ConnectionCheck}};
function WorkflowConnections() {
  const {data,error,reload}=useLoad(()=>api<WorkflowStatus>("/access-control/workflow"));
  const act=useAction();
  const [checked,setChecked]=useState<WorkflowStatus|null>(null);
  const [confirm,setConfirm]=useState(false);
  const [deliveryMessage,setDeliveryMessage]=useState("");
  const verify=()=>{setChecked(null);void act.run(async()=>{setChecked(await api<WorkflowStatus>("/access-control/workflow?verify=1"));});};
  const send=()=>{setConfirm(false);setDeliveryMessage("");void act.run(async()=>{const r=await api<{state:string;detail:string}>("/access-control/workflow",{method:"POST",body:{action:"deliver-next",confirmed:true}});setDeliveryMessage(r.detail);reload();});};
  const checks=checked?.checks;
  const cards = data ? [
    {name:"Cloudflare AI", ready:data.ai, check:checks?.ai},
    {name:"Sanity CMS", ready:data.sanity, check:checks?.sanity},
    {name:"GSA HQ Events", ready:data.notion.events, check:checks?.notion.events},
    {name:"GSA HQ Tasks", ready:data.notion.tasks, check:checks?.notion.tasks},
    {name:"GSA HQ Website Archive", ready:data.notion.website, check:checks?.notion.website},
  ] : [];
  return <Panel title="Workflow connections & sync" actions={<div className="flex flex-wrap gap-2"><Button variant="quiet" disabled={act.busy} onClick={()=>{setChecked(null);reload();}}>Refresh queue</Button><Button disabled={act.busy} onClick={verify}>{act.busy?"Working…":"Verify connections"}</Button></div>}>
    <p className="text-sm text-slate-700">Cloudflare D1 is the event and task authority. Verify connections without changing external records.</p>
    {(error||act.error)&&<Notice>{act.error??error}</Notice>}
    {data&&<div className="mt-3 space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {cards.map(({name,ready,check})=><div key={name} className="rounded-lg border border-slate-200 bg-white p-3"><p className="font-semibold text-drexel-navy">{name}</p><p className={check?.state==="verified"?"text-sm font-semibold text-emerald-800":"text-sm text-slate-600"}>{check?({verified:"Read verified",configured:"Binding present",missing:"Not configured",invalid:"Configuration needs attention",denied:"Access denied",unreachable:"Provider unavailable"}[check.state]??check.state):(ready?"Configuration present — not verified":"Not configured")}</p>{check&&<p className="mt-1 text-xs text-slate-600">{check.detail}</p>}</div>)}
      </div>
      <div className="flex flex-wrap gap-3 text-sm"><a className="font-semibold underline" href="https://www.notion.so/my-integrations" target="_blank" rel="noreferrer">Manage Notion connections</a><a className="font-semibold underline" href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer">Manage Cloudflare variables</a></div>
      {data.counts.length?<ul className="divide-y divide-slate-200">{data.counts.map(row=><li key={row.target+row.state} className="flex justify-between gap-3 py-2 text-sm"><span>{row.target.replaceAll("_"," ")} · {row.state}</span><strong>{row.count}</strong></li>)}</ul>:<p className="text-sm text-slate-600">No queued workflow changes.</p>}
      <p className="text-sm text-slate-700">{data.delivery==="manual-notion"?"Manual Notion delivery is enabled for event and task snapshots.":"Notion delivery is disabled. Set WORKFLOW_NOTION_WRITE_ENABLED=true only after verifying dedicated HQ sources."} Sanity draft delivery and website archive delivery are not automated here.</p>
      {data.delivery==="manual-notion"&&<Button disabled={act.busy||!data.counts.some(r=>r.state==="pending"&&["notion_event","notion_task"].includes(r.target))} onClick={()=>setConfirm(true)}>Deliver next Notion update</Button>}
      {confirm&&<div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3"><p className="text-sm">Send one queued event or task snapshot to the configured GSA HQ source? No public website content will be published.</p><div className="flex gap-2"><Button disabled={act.busy} onClick={send}>Confirm delivery</Button><Button variant="quiet" onClick={()=>setConfirm(false)}>Cancel</Button></div></div>}
      {deliveryMessage&&<Notice>{deliveryMessage}</Notice>}
    </div>}
  </Panel>;
}
