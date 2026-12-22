import type { D1Database } from "./types.ts";
import { HttpError } from "./http.ts";
type Kind="training"|"finance";
type RecordInfo={id:number;title:string;detail:string;amount:number|null};
const sql={
 training:{
   legacy:"SELECT id,title,printf('slug: %s · required: %d · active: %d',slug,required,active) detail,NULL amount FROM training_modules",
   advanced:"SELECT id,title,printf('slug: %s · required: %d · active: %d',slug,required,active) detail,NULL amount FROM advanced_training_modules",
   advancedId:"id"
 },
 finance:{
   legacy:"SELECT id,title,fiscal_year||' · '||department||' · '||status||' · actual cents: '||COALESCE(actual_cents,'unknown') detail,amount_cents amount FROM purchases",
   advanced:"SELECT s.id,s.item title,y.label||' · '||b.name||' · '||s.status detail,s.amount_cents amount FROM fin_spend s JOIN fin_budgets b ON b.id=s.budget_id JOIN fin_years y ON y.id=b.year_id",
   advancedId:"s.id"
 }
} as const;
export async function reconciliationReport(db:D1Database,kind:Kind){
  const q=sql[kind];
  const [left,right,links]=await db.batch([
    db.prepare(q.legacy+" ORDER BY id LIMIT 501"),
    db.prepare(q.advanced+" ORDER BY "+q.advancedId+" LIMIT 501"),
    db.prepare("SELECT * FROM workflow_reconciliation WHERE kind=?1 ORDER BY id LIMIT 501").bind(kind)
  ]);
  const legacy=left.results as RecordInfo[],advanced=right.results as RecordInfo[];
  const reviews=(links.results as {legacy_id:number;advanced_id:number;legacy_snapshot:string;advanced_snapshot:string}[]).map(l=>({...l,needs_review:JSON.stringify(legacy.find(x=>x.id===l.legacy_id))!==l.legacy_snapshot||JSON.stringify(advanced.find(x=>x.id===l.advanced_id))!==l.advanced_snapshot}));
  return {legacy:legacy.slice(0,500),advanced:advanced.slice(0,500),links:reviews.slice(0,500),truncated:[left,right,links].some(r=>r.results.length>500)};
}
export async function recordReconciliation(db:D1Database,kind:Kind,legacyId:number,advancedId:number,rationale:string,actor:string){
  const q=sql[kind];
  const left=await db.prepare(q.legacy+" WHERE id=?1").bind(legacyId).first<RecordInfo>();
  const right=await db.prepare(q.advanced+" WHERE "+q.advancedId+"=?1").bind(advancedId).first<RecordInfo>();
  if(!left||!right)throw new HttpError(404,"Both records must exist.");
  // Review mappings are immutable evidence only; amounts and completion remain in their own ledgers.
  try{
    await db.batch([
      db.prepare("INSERT INTO workflow_reconciliation(kind,legacy_id,advanced_id,legacy_snapshot,advanced_snapshot,rationale,reviewed_by) VALUES(?1,?2,?3,?4,?5,?6,?7)").bind(kind,legacyId,advancedId,JSON.stringify(left),JSON.stringify(right),rationale,actor),
      db.prepare("INSERT INTO audit_log(actor_email,action,entity,entity_id,detail) VALUES(?1,'reconcile_records','workflow_reconciliation',last_insert_rowid(),json_object('kind',?2,'legacy',?3,'advanced',?4))").bind(actor,kind,legacyId,advancedId)
    ]);
  }catch{throw new HttpError(409,"The record may already be linked. Review existing mappings.");}
  return {linked:true};
}
