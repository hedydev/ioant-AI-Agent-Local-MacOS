import test from 'node:test';
import assert from 'node:assert/strict';
import {assessDeliveryStaffing} from '../console/team-staffing-assessment.mjs';
const m=(id,role,state='idle',bound=true)=>({id,name:id,role,state,bound});
const current=[m('C','lead'),m('A','developer'),m('B','developer')];
test('existing Lab has two different developers and keeps QA and preview distinct',()=>{
 const a=assessDeliveryStaffing(current);
 assert.equal(a.staffingReady,false);
 assert.deepEqual(a.coverage.filter(x=>x.absent).map(x=>[x.role,x.absent]),[['qa',1],['devops',1]]);
 assert.equal(a.workflow.find(x=>x.id==='logic').candidate.id,'A');
 assert.equal(a.workflow.find(x=>x.id==='ui').candidate.id,'B');
 assert.deepEqual(a.workflow.find(x=>x.id==='preview').dependsOn,['qa']);
});
test('unbound or busy staff do not count as available, unlike missing posts',()=>{
 const a=assessDeliveryStaffing([...current,m('Q','qa','idle',false),m('O','devops','working')]);
 assert.equal(a.staffingReady,false);
 assert.deepEqual(a.coverage.filter(x=>x.unavailable).map(x=>[x.role,x.absent,x.unavailable]),[['qa',0,1],['devops',0,1]]);
});
test('all ready is a staffing fact, not task creation; repeated identities cannot fill a slot twice',()=>{
 assert.equal(assessDeliveryStaffing([...current,m('Q','qa'),m('O','devops')]).staffingReady,true);
 assert.equal(assessDeliveryStaffing([current[0],current[1],current[1],m('Q','qa'),m('O','devops')]).staffingReady,false);
});
