"use client";
import type { ReactNode } from "react";
import { Button, Notice } from "./ui";

export type ModuleTab = {key:string;label:string;visible:boolean;content:ReactNode};
/** Merge navigation only: legacy and newer data stores remain deliberately distinct and permission checked. */
export function ConsolidatedSection({section,initial,tabs,onSelect}:{section:string;initial:string;tabs:ModuleTab[];onSelect:(key:string)=>void}) {
  const selected=tabs.find(t=>t.key===initial)??tabs[0];
  if(!selected)return <Notice>No available tools in this section.</Notice>;
  return <div className="space-y-6">
    {tabs.length>1&&<nav aria-label={section+" tools"} className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">{tabs.map(t=><Button key={t.key} variant={t.key===selected.key?"primary":"quiet"} aria-current={t.key===selected.key?"page":undefined} onClick={()=>onSelect(t.key)}>{t.label}</Button>)}</nav>}
    {tabs.length>1&&["finance","calendar","training"].includes(section)&&<p className="text-sm text-slate-600">The combined overview lists both sources. Edit records in their original tools; no automatic duplicate merging or transfer of completion credit.</p>}
    <div key={selected.key}>{selected.content}</div>
  </div>;
}
