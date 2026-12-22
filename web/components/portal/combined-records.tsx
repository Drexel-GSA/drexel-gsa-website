"use client";

import { api } from "./api";
import { Notice, Panel, Button, useLoad } from "./ui";

type Row = { key:string; title:string; source:string; detail:string; date?:string };
type LegacyTraining = {modules:{id:number;title:string;required:number}[];completed:{module_id:number}[]};
type Lessons = {modules:{id:number;title:string;required:number;published:boolean;for_me:boolean;my_due:string|null}[];completed:{module_id:number}[]};
type LegacyCalendar = {events:{event_id:string;key:string|null;title:string;startsAt:string;status:string}[];tasks:{id:number;title:string;due_on:string|null;done_at:string|null}[];deadlines:{id:number;title:string;due_on:string;done_at:string|null}[];warning:string|null};
type Calendar = {deadlines:{id:number;title:string;due_on:string;kind:string;done_at:string|null}[]};
type LegacyFinance = {fy:string;purchases:{id:number;title:string;department:string;amount_cents:number;status:string}[]};
type Fiscal = {year:{label:string;starts_on:string;ends_on:string}|null;spend:{id:number;item:string;amount_cents:number;status:string}[]};
type Combined = {rows:Row[];note?:string};
const money=(cents:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100);
const date=(d:Date)=>d.toISOString().slice(0,10);

/** Existing, individually authorized endpoints supply the records. Namespaced keys preserve IDs.
 * Never sum two ledgers, transfer training credit, or deduplicate events by title. */
async function getCombined(section:"training"|"finance"|"calendar"):Promise<Combined> {
  if(section==="training") {
    const [legacy,advanced]=await Promise.all([api<LegacyTraining>("/training"),api<Lessons>("/advanced/training")]);
    const old=new Set(legacy.completed.map(c=>c.module_id)), newer=new Set(advanced.completed.map(c=>c.module_id));
    return {rows:[
      ...legacy.modules.map(m=>({key:"quest:"+m.id,title:m.title,source:"Training & quests",detail:(m.required?"Required · ":"Optional · ")+(old.has(m.id)?"Complete":"Remaining")})),
      ...advanced.modules.filter(m=>m.published&&m.for_me).map(m=>({key:"lesson:"+m.id,title:m.title,source:"Lessons",detail:(m.required?"Required · ":"Optional · ")+(newer.has(m.id)?"Complete":"Remaining"),date:m.my_due??undefined}))
    ]};
  }
  if(section==="calendar") {
    const now=new Date(),from=date(new Date(now.getTime()-7*864e5)),to=date(new Date(now.getTime()+90*864e5));
    const [legacy,advanced]=await Promise.all([api<LegacyCalendar>(`/calendar?from=${from}&to=${to}`),api<Calendar>("/advanced/deadlines?all=1")]);
    return {note:legacy.warning?"Published events could not be loaded; other records are shown.":undefined,rows:[
      ...legacy.events.map(m=>({key:"site:"+m.event_id+":"+(m.key??"single"),title:m.title,source:"Published event",detail:m.status,date:m.startsAt.slice(0,10)})),
      ...legacy.tasks.filter(m=>m.due_on).map(m=>({key:"event-task:"+m.id,title:m.title,source:"Event task",detail:m.done_at?"Complete":"Open",date:m.due_on!})),
      ...legacy.deadlines.map(m=>({key:"deadline:"+m.id,title:m.title,source:"Board deadline",detail:m.done_at?"Complete":"Open",date:m.due_on})),
      ...advanced.deadlines.filter(m=>m.due_on>=from&&m.due_on<=to).map(m=>({key:"planning:"+m.id,title:m.title,source:"Planning "+m.kind,detail:m.done_at?"Complete":"Open",date:m.due_on}))
    ].sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title))};
  }
  const [legacy,fiscal]=await Promise.all([api<LegacyFinance>("/finance"),api<Fiscal>("/advanced/finance")]);
  return {note:`Purchases: ${legacy.fy}. Fiscal ledger: ${fiscal.year?.label??"No fiscal year selected"}. Review possible overlaps before calculating totals.`,rows:[
    ...legacy.purchases.map(m=>({key:"purchase:"+m.id,title:m.title,source:"Purchase tracker",detail:`${m.department} · ${money(m.amount_cents)} · ${m.status}`})),
    ...fiscal.spend.map(m=>({key:"spend:"+m.id,title:m.item,source:"Fiscal spending",detail:`${money(m.amount_cents)} · ${m.status}`}))
  ]};
}
export function CombinedRecords({section}:{section:"training"|"finance"|"calendar"}) {
  const {data,error,reload}=useLoad(()=>getCombined(section),section);
  return <Panel title={section==="calendar"?"All upcoming dates":section==="training"?"My training progress":"Purchase and spending review"} actions={<Button variant="quiet" onClick={reload}>Refresh</Button>}>
    <p className="mb-4 text-sm text-slate-600">{section==="calendar"?"Next 90 days and preceding 7 days.":section==="training"?"Required quests and applicable published lessons.": "Use the original record's tool to make changes."} Records retain their source and separate histories.</p>
    {error&&<Notice>{error}</Notice>}
    {!data&&!error&&<p role="status">Loading records…</p>}
    {data?.note&&<p className="mb-3 text-sm text-slate-700">{data.note}</p>}
    {data&&<><p className="mb-3 text-sm font-semibold">{data.rows.length} records</p><ul className="divide-y divide-slate-200">{data.rows.map(r=><li key={r.key} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="font-semibold text-drexel-navy">{r.title}</p><p className="text-sm text-slate-600">{r.source} · {r.detail}</p></div>{r.date&&<time className="text-sm" dateTime={r.date}>{r.date}</time>}</li>)}</ul>{data.rows.length===0&&<p>No records in this view.</p>}</>}
  </Panel>;
}
