"use client";
import { api, ApiError, day } from "./api";
import { Button, Notice, Panel, useAction, useLoad } from "./ui";

type Task = { id:number; title:string; department:string; due_on:string; status:"todo"|"doing"|"done"; workflow_review_required:number; can_status:boolean };
type Data = { tasks:Task[]; eventStatus:string };
export function WorkflowTasks({planId,refreshKey,onSaved}:{planId:number;refreshKey:string;onSaved:()=>void}) {
  const path = `/plans/${planId}/workflow-tasks`;
  const {data,error,reload} = useLoad(()=>api<Data>(path).catch(e=>{
    if(e instanceof ApiError && (e.status===403||e.status===404)) return null;
    throw e;
  }), `${planId}:${refreshKey}`);
  const act = useAction();
  if(error) return <Notice>{error}</Notice>;
  if(!data?.tasks.length) return null;
  return <Panel title="Department tasks">
    <p className="mb-3 text-sm text-slate-600">Reviewed tasks linked to this event. Only authorized departments can update their assigned work.</p>
    {act.error && <Notice>{act.error}</Notice>}
    <ul className="divide-y divide-slate-200">
      {data.tasks.map(t=><li key={t.id} className="py-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold text-drexel-navy">{t.title}</p><p className="text-sm text-slate-600">{t.department} · {day(t.due_on)}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-sm">{t.status==="done"?"Done":t.status==="doing"?"In progress":"To do"}</span></div>
        {!!t.workflow_review_required && <p className="mt-1 text-sm text-amber-900">Event changed — review this task and its deadline.</p>}
        {t.can_status && data.eventStatus==="planning" && <div className="mt-2 flex flex-wrap gap-2">{(["todo","doing","done"] as const).filter(s=>s!==t.status).map(s=><Button key={s} variant="quiet" disabled={act.busy} onClick={()=>act.run(()=>api(path,{method:"POST",body:{taskId:t.id,status:s}}),()=>{reload();onSaved();})}>{s==="todo"?"Reopen":s==="doing"?"Start":"Mark done"}</Button>)}</div>}
      </li>)}
    </ul>
  </Panel>;
}
