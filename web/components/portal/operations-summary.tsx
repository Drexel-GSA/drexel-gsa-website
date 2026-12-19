"use client";
import { api, easternToday } from "./api";
import { Panel, useLoad } from "./ui";
type Item={label:string;detail:string;href:string};
export function OperationsSummary({modules}:{modules:string[]}) {
  const key=modules.join(",");
  const data=useLoad(async()=>{
    const enabled=key.split(",");
    const load=async<T,>(name:string,path:string):Promise<T|null>=>enabled.includes(name)?api<T>("/advanced"+path).catch(()=>null):null;
    const [checks,office,motions,finance,calendar,training,awards]=await Promise.all([
      load<{people:{kind:string;items:{state:string}[]}[]}>("checklists","/checklists"),
      load<{rows:{status:string}[]}>("office","/office"),
      load<{motions:{status:string}[]}>("motions","/motions"),
      load<{spend:{status:string}[]}>("finance","/finance"),
      load<{deadlines:{title:string;due_on:string;kind:string;done_at:string|null}[]}>("calendar","/deadlines"),
      load<{modules:{required:number;for_me?:boolean;published?:boolean}[];completed:unknown[]}>("training","/training"),
      load<{awards:{status:string}[]}>("awards","/awards?mine=1"),
    ]);
    const items:Item[]=[];
    if(checks)items.push({label:"Joining & leaving",detail:`${checks.people.filter(p=>p.items.some(i=>i.state==="open")).length} members with open steps`,href:"#manage/transition"});
    if(office)items.push({label:"Office access",detail:`${office.rows.filter(r=>["requested","removing"].includes(r.status)).length} access requests or removals`,href:"#manage/office"});
    if(motions)items.push({label:"Votes",detail:`${motions.motions.filter(m=>m.status==="open").length} open motions`,href:"#votes"});
    if(finance)items.push({label:"Fiscal spending",detail:`${finance.spend.filter(s=>s.status==="requested").length} requests awaiting Finance`,href:"#finance/fiscal"});
    if(calendar){const next=calendar.deadlines.filter(d=>d.due_on>=easternToday()&&d.kind!=="holiday"&&!d.done_at).sort((a,b)=>a.due_on.localeCompare(b.due_on))[0];items.push({label:"Planning calendar",detail:next?`${next.due_on}: ${next.title}`:"No upcoming planning dates",href:"#calendar/planning"});}
    if(training)items.push({label:"Lesson training",detail:`${training.modules.filter(m=>m.required&&m.for_me!==false&&m.published!==false).length} required lessons available`,href:"#training/lessons"});
    if(awards)items.push({label:"Academic Affairs awards",detail:`${awards.awards.length} assigned reviews`,href:"#departments/academic-affairs/funding"});
    return items;
  },key);
  if(!data.data?.length)return null;
  return <div className="px-5 pb-10 sm:px-8 lg:px-10"><Panel title="Board operations"><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.data.map(i=><li key={i.href}><a className="block rounded-2xl bg-white p-4 hover:shadow-sm focus-visible:outline-2" href={i.href}><p className="font-semibold text-drexel-blue">{i.label}</p><p className="mt-1 text-sm text-slate-700">{i.detail}</p></a></li>)}</ul></Panel></div>;
}
