import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamWorkforceRequests} from '../console/team-workforce-requests.mjs';
import {reserveOneQa} from '../scripts/ai-team-lab-reserve-qa.mjs';
const members=[{actor:'A',role:'developer'},{actor:'B',role:'developer'},{actor:'C',role:'lead'}];
const plan={version:1,feedbackActors:['A','B']};
test('the owner-approved single QA seat is idempotent and does not create a member',()=>{
 const s=openTeamWorkforceRequests(':memory:');
 try{
  const x=reserveOneQa(s,{members,plan}),y=reserveOneQa(s,{members,plan});
  assert.equal(x.requestId,y.requestId);assert.equal(x.reserved,1);assert.equal(x.qaMemberCreated,false);
  assert.equal(x.qaChatCreated,false);assert.equal(s.reserved('ai-team-lab'),1);
 }finally{s.close();}
});
test('requires reviewed scope and does not duplicate other pending QA requests',()=>{
 const s=openTeamWorkforceRequests(':memory:');
 try{
  assert.throws(()=>reserveOneQa(s,{members,plan:{version:1,feedbackActors:['A']}}),/SCOPE_UNVERIFIED/);
  s.request('ai-team-lab','another-owner',{requestKey:'other',role:'qa',count:1,reason:'Existing request'});
  assert.throws(()=>reserveOneQa(s,{members,plan}),/ALREADY_REQUESTED/);
 }finally{s.close();}
});
