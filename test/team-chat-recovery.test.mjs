import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChatRecovery,openChatRecoveryReviews} from '../console/team-chat-recovery.mjs';

const projectKey='ai-team-lab',member={id:'dev-a',generation:2,state:'idle',task_id:null},observedAt=100000,now=observedAt+120000;
const chat={id:'owner-msg',memberId:member.id,generation:2,observedAt,state:'not_sent',body:'private body never included'};
const input={projectKey,member,ownerChat:chat,now,lastConfirmedAt:95000};

test('only current-generation facts are shown; recent sending and confirmed success do not become a limit incident',()=>{
 assert.equal(buildChatRecovery({...input,ownerChat:{...chat,generation:1}}),null);
 assert.equal(buildChatRecovery({...input,ownerChat:{...chat,state:'complete'}}),null);
 assert.equal(buildChatRecovery({...input,ownerChat:{...chat,state:'sending'},now:observedAt+119999}),null);
 const card=buildChatRecovery({...input,ownerChat:{...chat,state:'sending'}});
 assert.equal(card.findings[0].code,'message_receipt_unverified');
 assert.equal(card.lastConfirmedAt,95000);
 assert.doesNotMatch(JSON.stringify(card),/private body|quota|context_limit/);
});

test('only durable owner review of current snapshot; confirmation never launches work',t=>{
 const store=openChatRecoveryReviews(':memory:');t.after(()=>store.close());
 const card=buildChatRecovery(input),receipt=store.confirm(card,card.digest);
 assert.equal(receipt.state,'reviewed');assert.equal(receipt.bindingChanged,false);assert.equal(receipt.dispatched,false);
 assert.equal(store.confirm(card,card.digest).reviewedAt,receipt.reviewedAt);
 const changed=buildChatRecovery({...input,lastConfirmedAt:97000});
 assert.throws(()=>store.confirm(changed,card.digest),/snapshot_changed/);
 assert.equal(store.find(changed),null);
 assert.equal(store.find(buildChatRecovery({...input,projectKey:'other-project'})),null);
});

test('unverified owner message, assigned work, and current uncertain dispatch prevent manual sign-off',t=>{
 const store=openChatRecoveryReviews(':memory:');t.after(()=>store.close());
 const active=buildChatRecovery({...input,member:{...member,state:'working',task_id:'task-7'},
  task:{projectKey,id:'task-7',title:'交付 UI',state:'running'},
  lanes:[{member:'dev-a',generation:2,state:'uncertain',id:'lane-1',updated_at:100005}],
  dispatches:[{member_id:'dev-a',generation:2,task_id:'task-7',state:'uncertain',id:'dispatch-a',updated_at:100005}]});
 assert.deepEqual(active.findings.map(v=>v.code),['message_not_submitted','execution_receipt_unverified','dispatch_receipt_unverified']);
 assert.deepEqual(active.blockers,['old_work_unsettled','active_task_requires_manual_reconcile']);
 assert.throws(()=>store.confirm(active,active.digest),/reconcile_required/);
 assert.equal(buildChatRecovery({...input,ownerChat:null,lanes:[{member:'dev-a',generation:1,state:'uncertain'}]}),null);
 assert.equal(buildChatRecovery({...input,ownerChat:null,dispatches:[{member_id:'dev-a',generation:1,state:'uncertain'}]}),null);
});
