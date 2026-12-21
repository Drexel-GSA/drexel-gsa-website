import assert from "node:assert/strict";
import { test } from "node:test";
import { ORG_ROLES } from "../department-policy.ts";
import { effectiveFlags, type PolicySnapshot } from "../portal-permissions.ts";
import { previewRole } from "../role-preview.ts";
const policy:PolicySnapshot={enabled:false,positions:[],rules:[]};

test("each organizational position has an isolated preview and a home item",()=>{
  for(const position of ORG_ROLES){
    const result=previewRole(position,"Communications","officer",policy,effectiveFlags({}));
    assert.equal(result.position,position);
    assert.equal(result.role,position==="president"||position==="evp"?"admin":"officer");
    assert.equal(result.currentSections[0].id,"home");
    assert.equal(result.enforcedSections[0].id,"home");
    assert.equal(new Set(result.currentSections.map(s=>s.id)).size,result.currentSections.length);
  }
});

test("legacy visibility differs from enforced roles, while advisor remains restricted",()=>{
  const chair=previewRole("chair","Communications","officer",policy,effectiveFlags({}));
  assert.ok(chair.currentSections.some(s=>s.id==="inventory"));
  assert.ok(!chair.enforcedSections.some(s=>s.id==="inventory"));
  assert.ok(chair.enforcedSections.some(s=>s.id==="website"));
  assert.ok(!chair.enforcedSections.some(s=>s.id==="access-control"));
  const advisor=previewRole("advisor","Finance","admin",policy,effectiveFlags({ADVANCED_PORTAL_ENABLED:"true"}));
  assert.equal(advisor.policyEnabled,true);
  assert.deepEqual(advisor.currentSections,advisor.enforcedSections);
  assert.ok(!advisor.currentSections.some(s=>s.id==="manage"));
});

test("feature switches and department overrides are honored without member exceptions",()=>{
  const custom:PolicySnapshot={enabled:true,positions:[],rules:[
    {subject_type:"member",subject_key:"0",page:"website",actions:"[]",scope:"none",expires_at:null},
    {subject_type:"department",subject_key:"communications|chair",page:"emails",actions:"[]",scope:"none",expires_at:null}
  ]};
  const chair=previewRole("chair","Communications","officer",custom,effectiveFlags({}));
  assert.ok(chair.currentSections.some(s=>s.id==="website"));
  assert.ok(!chair.currentSections.some(s=>s.id==="emails"));
  const off=previewRole("president",null,"admin",custom,effectiveFlags({}));
  const on=previewRole("president",null,"admin",custom,effectiveFlags({ADVANCED_PORTAL_ENABLED:"true"}));
  assert.ok(!off.currentSections.some(s=>s.id==="library"));
  assert.ok(on.currentSections.some(s=>s.id==="library"));
  assert.equal(on.current.find(r=>r.page==="advanced-awards")?.visible,false);
});
