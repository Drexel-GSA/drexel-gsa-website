"use client";
import { useState } from "react";
import { Requests } from "./requests";
import { SpaceRequestInbox } from "./inventory";
import type { RequestCounts } from "./notifications";
import type { Me } from "./api";

const types = [
  {kind:"cosponsor",label:"Co-sponsorship"},
  {kind:"feedback",label:"Feedback"},
  {kind:"lounge",label:"Lounge bookings"},
  {kind:"equipment",label:"Equipment loans"},
] as const;
type Kind = typeof types[number]["kind"];
export function RequestInbox({me,general,space,counts,onChange,permissions,canDecide}:{me:Me;general:boolean;space:boolean;counts?:RequestCounts;onChange:()=>void;permissions:{edit:boolean;approve:boolean;redact:boolean};canDecide:boolean}){
  const [selected,setSelected]=useState<Kind>("cosponsor");
  const visible=types.filter(({kind})=>(kind==="cosponsor"||kind==="feedback")?general:space);
  const current=visible.find(x=>x.kind===selected)??visible[0];
  if(!current) return null;
  const n=(kind:Kind)=>counts?.[kind]===undefined?null:counts[kind]!+(kind==="equipment"?(counts.returns??0):0);
  return <div className="space-y-5">
    <p className="text-slate-700">Requests submitted through the public website. Review them here; outstanding counts include new requests, triage and equipment awaiting return. Approved lounge bookings are complete for this inbox.</p>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Request categories">
      {visible.map(t=><button key={t.kind} type="button" aria-pressed={current.kind===t.kind} onClick={()=>setSelected(t.kind)} className={`min-h-24 rounded-2xl border p-4 text-left focus-visible:outline-2 focus-visible:outline-drexel-blue ${current.kind===t.kind?"border-drexel-navy bg-drexel-navy text-white":"border-slate-200 bg-white text-drexel-navy"}`}>
        <span className="block font-semibold">{t.label}</span><span className="mt-1 block text-2xl font-bold">{n(t.kind)??"—"}</span><span className="text-sm">Outstanding</span>
      </button>)}
    </div>
    {space&&counts?.returns!==undefined&&<p className="text-sm text-slate-700">{counts.returns} approved equipment request{counts.returns===1?"":"s"} awaiting return.</p>}
    {current.kind==="cosponsor"||current.kind==="feedback"?<Requests key={current.kind} me={me} permissions={permissions} kind={current.kind} onChange={onChange}/>:<SpaceRequestInbox canDecide={canDecide} key={current.kind} kind={current.kind} onChange={onChange}/>}
  </div>;
}
