import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {defaultGrant,inferOrgRole} from "../department-policy.ts";
import {memberAccess,effectiveFlags} from "../portal-permissions.ts";
import type {Member} from "../types.ts";
test("Advisor title is recognized and restricted even when organizational policy is disabled",()=>{
 const member={id:9,role:"officer",title:"Advisor",department:"Advisors",active:1,email:"advisor@drexel.edu"} as Member;
 assert.equal(inferOrgRole(member),"advisor");
 const access=memberAccess({},member,[],effectiveFlags({}),{enabled:false,positions:[],rules:[]});
 assert.equal(access.policyEnabled,true);
 assert.deepEqual(access.pages.sort(),["calendar","departments","resources","team"]);
 for(const p of ["finance","website","access-control","plans","emails","inventory"]) assert.deepEqual(defaultGrant(member,"advisor",p),{scope:"none",actions:[]});
 assert.deepEqual(defaultGrant(member,"advisor","calendar"),{scope:"all",actions:["view"]});
});
test("0021 preserves existing assignments and allows advisor position",()=>{
 const db=new DatabaseSync(":memory:");
 try {
  const root=new URL("../migrations/",import.meta.url);
  for(const name of readdirSync(root).filter(n=>n.endsWith(".sql")&&n<"0021").sort()) db.exec(readFileSync(new URL(name,root),"utf8"));
  db.exec("INSERT INTO members(id,email,name,role) VALUES(1,'existing@drexel.edu','Existing','officer'),(2,'advisor@drexel.edu','Advisor','officer'); INSERT INTO portal_member_positions(member_id,position,updated_by) VALUES(1,'chair','setup')");
  db.exec(readFileSync(new URL("0021_advisors_workflow_delivery.sql",root),"utf8"));
  db.exec("INSERT INTO portal_member_positions(member_id,position,updated_by) VALUES(2,'advisor','setup')");
  assert.deepEqual(db.prepare("SELECT position FROM portal_member_positions ORDER BY member_id").all().map(x=>x.position),["chair","advisor"]);
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length,0);
 }finally{db.close();}
});
