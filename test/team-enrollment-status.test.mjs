import test from 'node:test';
import assert from 'node:assert/strict';
import {projectEnrollmentStatus} from '../console/team-enrollment-status.mjs';
const member={id:'new-qa',role:'qa',state:'unbound',generation:0};
const id='11111111-2222-4333-8444-555555555555';
const at=(fields={})=>projectEnrollmentStatus({member,binding:{state:'unbound'},projectRegistered:true,leadOwnerId:'lab-lead',now:1000,...fields});
test('new QA without registered chat is a concrete no-create-evidence state owned by Lead',()=>{
 const q=at();
 assert.equal(q.state,'waiting_for_chat');
 assert.equal(q.lastVerified,'member');
 assert.equal(q.leadOwnerId,'lab-lead');
 assert.equal(q.nextActor,'lead');
 assert.equal(q.operationId,null);
 assert.match(q.reason,/没有本代会话创建回执/);
});
test('unknown and acknowledged creation must not be interpreted as no chat',()=>{
 const row={generation:1,requestId:id};
 assert.equal(at({creation:{...row,state:'reserved'}}).state,'creation_reserved');
 const blocked=at({creation:{...row,state:'uncertain'}});
 assert.equal(blocked.state,'creation_unknown');assert.equal(blocked.operationId,id);
 assert.match(blocked.nextAction,/不要重建/);
 assert.equal(at({creation:{...row,state:'acknowledged'}}).state,'provider_ack');
 assert.equal(at({creation:{...row,generation:0,state:'uncertain'}}).state,'waiting_for_chat');
});
test('candidate, binding and current role acknowledgement are separate stages',()=>{
 assert.equal(at({candidate:{generation:1}}).state,'verification_required');
 assert.equal(at({candidate:{generation:1,verifiedAt:999}}).state,'binding_pending');
 assert.equal(at({candidate:{generation:1,verifiedAt:1001}}).state,'verification_required');
 const bound={member:{...member,generation:1,state:'idle'},binding:{state:'bound'}};
 assert.equal(at({...bound,onboarding:{generation:0,ready:true}}).state,'onboarding_pending');
 assert.equal(at({...bound,lane:{id,generation:1,state:'running',work_key:'onboard:digest'}}).state,'onboarding_running');
 assert.equal(at({...bound,lane:{id,generation:1,state:'uncertain',work_key:'onboard:digest'}}).state,'onboarding_unknown');
 assert.equal(at({...bound,onboarding:{generation:1,ready:true}}).state,'ready');
});
