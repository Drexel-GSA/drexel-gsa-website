import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { routeAction } from "../action-guard.ts";
import { routePages } from "../portal-permissions.ts";
import { defaultGrant, inferOrgRole } from "../department-policy.ts";
import type { Member } from "../types.ts";

test("each portal handler has a recognized page/action route or explicit identity exception",()=>{
  const base=new URL("../../functions/api/portal/",import.meta.url);
  const files=readdirSync(base,{recursive:true,encoding:"utf8"}).filter(f=>f.endsWith(".ts")&&!f.split(/[\\/]/).at(-1)!.startsWith("_"));
  for(const file of files) {
    const path=file.replace(/\\/g,"/").replace(/\.ts$/,"").replace(/\/index$/,"").replace(/\[[^\]]+\]/g,"123");
    assert.notEqual(routePages("/api/portal/"+path),null,file);
    if(["me","notifications"].includes(path)) continue;
    for(const match of readFileSync(new URL(file.replace(/\\/g,"/"),base),"utf8").matchAll(/export (?:const|async function|function) onRequest(Get|Post|Patch|Put|Delete|Head|Options)\b/g))
      assert.ok(routeAction("/api/portal/"+path,match[1].toUpperCase()),file+" "+match[1]);
  }
});
test("VP and chair templates differ and officer titles never grant technical admin",()=>{
  const person={id:2,role:"officer",active:1,department:"Communications",title:"Vice President of Communications"} as Member;
  assert.equal(inferOrgRole(person),"vp");
  assert.equal(inferOrgRole({...person,title:"Co-Chair, Communications"}),"chair");
  assert.notEqual(inferOrgRole({...person,title:"President"}),"president");
  assert.ok(defaultGrant(person,"vp","website").actions.includes("approve"));
  assert.ok(!defaultGrant(person,"chair","website").actions.includes("approve"));
  assert.deepEqual(defaultGrant({...person,department:"Finance"},"chair","website").actions,[]);
});

