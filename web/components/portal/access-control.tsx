"use client";

import { useState } from "react";
import { api } from "./api";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";

type Person = { id:number; email:string; name:string; role:string; active:boolean; superAdmin:boolean; pages:string[]; editable:string[]; denied:string[] };
type Data = { superAdmin:boolean; pages:Record<string,string>; features:Record<string,string>; flags:Record<string,boolean>; members:Person[] };
const descriptions: Record<string,string> = {
  ADVANCED_PORTAL_ENABLED:"Opens the advanced admin pilot; existing portal features are unaffected.",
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
  const act=useAction();
  const [selected,setSelected]=useState(0);
  const [saved,setSaved]=useState(false);
  const d=loaded.data;
  const person=d?.members.find(m=>m.id===selected) ?? d?.members.find(m=>m.active);
  const save=(body:unknown)=>{setSaved(false);void act.run(()=>api("/access-control",{method:"PATCH",body}),()=>{loaded.reload();refresh();setSaved(true);});};
  if(!d) return <Notice>{loaded.error??"Loading access control…"}</Notice>;
  return <div className="space-y-6">
    {(loaded.error||act.error)&&<Notice>{act.error??loaded.error}</Notice>}
    {saved&&<Notice kind="ok">Access settings saved.</Notice>}
    {d.superAdmin&&<Panel title="Global feature switches">
      <p className="mb-4 text-sm text-slate-600">Only accounts listed in BOOTSTRAP_ADMINS can change these switches. Changes apply to the next API request without a deployment.</p>
      <ul className="divide-y divide-slate-200">{Object.entries(d.features).map(([key,label])=>{
        const locked=key==="ADVANCED_APPLICATIONS_ENABLED"||key==="ADVANCED_RECEIPTS_ENABLED";
        return <li key={key} className="flex items-center justify-between gap-4 py-3"><div><p className="font-semibold text-drexel-navy">{label}{locked?" · Locked":""}</p><p className="text-sm text-slate-600">{descriptions[key]}</p></div><Switch label={label} on={!!d.flags[key]} disabled={act.busy||locked} change={()=>save({kind:"feature",feature:key,enabled:!d.flags[key]})}/></li>;
      })}</ul>
    </Panel>}
    <Panel title="Member permissions" actions={<Button variant="quiet" onClick={loaded.reload}>Refresh</Button>}>
      <p className="mb-4 text-sm text-slate-600">Choose a board member to see their page access. Turning a page off hides it and blocks its API. Existing role and department rules still apply. Home is always available.</p>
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
  </div>;
}
