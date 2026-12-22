"use client";
import { useState } from "react";
import { api } from "./api";
import { Button, Field, inputCls, Notice, Panel, useAction, useLoad } from "./ui";
type Entry={id:number;title:string;detail:string;amount:number|null};
type Link={id:number;legacy_id:number;advanced_id:number;rationale:string;reviewed_at:string;needs_review:boolean};
type Data={legacy:Entry[];advanced:Entry[];links:Link[];truncated:boolean};
const label=(e:Entry)=>`#${e.id} · ${e.title} · ${e.detail}`+(e.amount===null?"":` · $${(e.amount/100).toFixed(2)}`);
export function Reconciliation(){
  const [kind,setKind]=useState<"training"|"finance">("training");
  return <Panel title="Historical record reconciliation"><div className="flex gap-2 flex-wrap"><Button variant={kind==="training"?"primary":"quiet"} onClick={()=>setKind("training")}>Training</Button><Button variant={kind==="finance"?"primary":"quiet"} onClick={()=>setKind("finance")}>Finance</Button></div><Review key={kind} kind={kind}/></Panel>;
}
function Review({kind}:{kind:"training"|"finance"}){
  const load=useLoad(()=>api<Data>("/access-control/reconciliation?kind="+kind),kind);
  const act=useAction();const [legacy,setLegacy]=useState(0);const [advanced,setAdvanced]=useState(0);const [why,setWhy]=useState("");
  const data=load.data;
  if(!data)return <Notice>{load.error??"Loading records…"}</Notice>;
  const left=data.legacy.find(e=>e.id===legacy),right=data.advanced.find(e=>e.id===advanced);
  const match=data.links;const leftIds=new Set(match.map(e=>e.legacy_id)),rightIds=new Set(match.map(e=>e.advanced_id));
  const candidates=left?data.advanced.filter(e=>!rightIds.has(e.id)&&e.title.trim().toLowerCase()===left.title.trim().toLowerCase()&&(left.amount===null||e.amount===left.amount)):[];
  return <div className="mt-4 space-y-3">
    <p className="text-sm">Review original records before linking. A link records reviewed correspondence only. No credits, balances or transaction history are changed.</p>
    <p className="text-sm">{data.legacy.length} legacy · {data.advanced.length} advanced · {match.length} reviewed links</p>
    {data.truncated&&<Notice>Only the first 500 records per source are shown. Do not treat this as the entire historical dataset.</Notice>}
    <Field label="Legacy record"><select className={inputCls} value={legacy} disabled={act.busy} onChange={e=>{setLegacy(Number(e.target.value));setAdvanced(0);}}><option value={0}>Select record</option>{data.legacy.filter(e=>!leftIds.has(e.id)).map(e=><option key={e.id} value={e.id}>{label(e)}</option>)}</select></Field>
    {candidates.length>0&&<p className="text-sm">{candidates.length} possible title/amount matches: {candidates.map(e=>"#"+e.id).join(", ")}. Check the actual records.</p>}
    <Field label="Advanced record"><select className={inputCls} value={advanced} disabled={act.busy} onChange={e=>setAdvanced(Number(e.target.value))}><option value={0}>Select record</option>{data.advanced.filter(e=>!rightIds.has(e.id)).map(e=><option key={e.id} value={e.id}>{label(e)}</option>)}</select></Field>
    {left&&right&&<div className="rounded border p-3 text-sm space-y-1"><div>Legacy: {label(left)}</div><div>Advanced: {label(right)}</div></div>}
    <Field label="Review rationale (no student information)"><textarea className={inputCls} maxLength={300} disabled={act.busy} value={why} onChange={e=>setWhy(e.target.value)}/></Field>
    <Button disabled={act.busy||!left||!right||why.trim().length<10||data.truncated} onClick={()=>{if(window.confirm("Record this reviewed link? No records will be merged."))void act.run(()=>api("/access-control/reconciliation",{method:"POST",body:{kind,legacyId:legacy,advancedId:advanced,rationale:why,confirmed:true}}),()=>{setLegacy(0);setAdvanced(0);setWhy("");load.reload();});}}>Record reviewed link</Button>
    {act.error&&<Notice>{act.error}</Notice>}
    <ul className="divide-y">{match.map(l=><li className="py-2 text-sm" key={l.id}>Legacy #{l.legacy_id} ↔ Advanced #{l.advanced_id} · {l.rationale} · {l.reviewed_at}{l.needs_review&&<strong className="block text-amber-800">Source changed or unavailable — review again before any migration.</strong>}</li>)}</ul>
  </div>;
}
