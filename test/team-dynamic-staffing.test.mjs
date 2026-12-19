import test from 'node:test';
import assert from 'node:assert/strict';
import {assessDynamicStaffing,validateRoleNeeds} from '../console/team-staffing-assessment.mjs';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
test('different approved work needs a different roster; an existing unbound employee is not a vacancy',()=>{
 const roster=[{id:'a',name:'A',role:'developer',state:'idle',bound:true},{id:'q',name:'QA',role:'qa',state:'unbound',bound:false}];
 const needs=validateRoleNeeds([{role:'qa',count:1,reason:'独立验收'}],['qa','devops']);
 assert.deepEqual(assessDynamicStaffing(needs,roster).map(r=>[r.role,r.absent,r.unavailable]),[['qa',0,1]]);
 const n=validateRoleNeeds([{role:'devops',count:2,reason:'明确的并行发布工作'}],['qa','devops']);
 assert.deepEqual(assessDynamicStaffing(n,roster).map(r=>[r.role,r.absent,r.unavailable]),[['devops',2,0]]);
});
test('unregistered, duplicate or Lead role cannot generate recruiting needs',()=>{
 for(const role of ['unregistered','lead'])assert.throws(()=>validateRoleNeeds([{role,count:1,reason:'x'}],['qa','lead']));
 const a={role:'qa',count:1,reason:'x'};assert.throws(()=>validateRoleNeeds([a,a],['qa']));
});
test('a completed chat converted twice creates only one product request',()=>{
 const d=openTeamProductRequests(':memory:');
 try{
  const a=d.promoteChat('lab','message-1','要一个网页');
  const b=d.promoteChat('lab','message-1','要一个网页');
  assert.equal(a.id,b.id);assert.equal(d.list('lab').length,1);assert.equal(a.state,'submitted');
 }finally{d.close();}
});
