import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamMembers} from '../console/team-members.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createSignedChatSwitch} from '../console/team-signed-chat-switch.mjs';

const projectKey='lab',memberId='dev-a',oldChat='source-chat',targetChatId='target-chat';
const args={projectKey,memberId,targetChatId,expectedGeneration:1,signoffId:'signed-receipt',packageDigest:'b'.repeat(64),expectedDigest:'a'.repeat(64),confirm:true};
function fixture(t){
 const members=openTeamMembers(':memory:'),execution=openEmployeeExecution(':memory:');
 t.after(()=>{members.close();execution.close();});
 members.create(projectKey,{name:'Dev A',role:'developer',provisionId:memberId});
 members.bind(projectKey,memberId,{sessionKey:oldChat,expectedGeneration:0});
 let safe=true,matches=true,registers=0;
 const ctrl=createSignedChatSwitch({members,execution,verifyReady:async a=>({state:safe?'ready_for_operator_review':'blocked',
  checks:{oldAccess:safe?'revoked':'unverified'},projectKey,memberId,generation:1,packageDigest:a.packageDigest,targetGeneration:3,
  bindingChanged:false,taskTransferred:false,dispatched:false}),
  validateCurrent(a,lane){
   assert.equal(execution.active(projectKey,memberId).id,lane.id);
   assert.throws(()=>execution.reserve({projectKey,memberId,generation:1,workKey:'new-message',kind:'instruction'}),/busy/);
   return {oldChat};
  },registerCandidate(a,c){registers++;return {chatId:a.targetChatId,generation:c.targetGeneration,verified:matches};}});
 return {ctrl,members,execution,safe:v=>{safe=v;},matches:v=>{matches=v;},registers:()=>registers};
}

test('explicit staging detaches the old Chat, reserves only signed target, and does not dispatch',async t=>{
 const f=fixture(t);
 await assert.rejects(f.ctrl.stage({...args,confirm:false}),/confirmation_required/);
 assert.equal(f.registers(),0);
 const stage=await f.ctrl.stage(args);
 assert.equal(stage.state,'awaiting_initialization');assert.equal(stage.targetGeneration,3);assert.equal(stage.taskTransferred,false);assert.equal(stage.dispatched,false);
 const parked=f.members.get(projectKey,memberId);
 assert.equal(parked.session_key,null);assert.equal(parked.generation,2);assert.equal(parked.state,'replacement_pending');
 assert.equal(f.execution.active(projectKey,memberId),null);
 assert.throws(()=>f.members.verifySession(projectKey,memberId,{sessionKey:oldChat,generation:1}),/stale_session/);
 assert.throws(()=>f.members.finishIdleReplacement(projectKey,memberId,{sessionKey:'wrong-chat',expectedGeneration:2}),/signed_chat_target_changed/);
 assert.equal((await f.ctrl.stage(args)).state,'awaiting_initialization');
 assert.equal(f.registers(),1);
 const next=f.members.finishIdleReplacement(projectKey,memberId,{sessionKey:targetChatId,expectedGeneration:2});
 assert.equal(next.generation,3);assert.equal(next.session_key,targetChatId);
 assert.equal((await f.ctrl.stage(args)).state,'new_chat_bound');assert.equal(f.registers(),1);
});

test('unknown revocation or active work never changes the existing Chat',async t=>{
 const f=fixture(t);f.safe(false);
 await assert.rejects(f.ctrl.stage(args),/not_ready/);
 assert.equal(f.members.get(projectKey,memberId).session_key,oldChat);assert.equal(f.registers(),0);
 f.safe(true);
 executionHold(f);
 await assert.rejects(f.ctrl.stage(args),/busy/);
 assert.equal(f.members.get(projectKey,memberId).session_key,oldChat);assert.equal(f.registers(),0);
});

test('unverified candidate does not detach old and an interrupted staged receipt can be read without replay',async t=>{
 const f=fixture(t);f.matches(false);
 await assert.rejects(f.ctrl.stage(args),/candidate_unverified/);
 assert.equal(f.members.get(projectKey,memberId).session_key,oldChat);
 assert.equal(f.execution.active(projectKey,memberId),null);
 // Stand in for a process exit immediately after the durable member transaction.
 const lane=f.execution.reserve({projectKey,memberId,generation:1,kind:'handoff',workKey:'chat-switch:crash-signoff'});
 f.members.stageSignedIdleReplacement(projectKey,memberId,{expectedGeneration:1,oldChat,targetChat:targetChatId,signoffId:'crash-signoff',packageDigest:args.packageDigest,leaseId:lane.id,oldAccessRevoked:true});
 assert.equal(f.ctrl.status({...args,signoffId:'crash-signoff'}).state,'awaiting_initialization');
 assert.equal(f.execution.active(projectKey,memberId).id,lane.id);
 const retry=await f.ctrl.stage({...args,signoffId:'crash-signoff'});
 assert.equal(retry.state,'awaiting_initialization');assert.equal(f.execution.active(projectKey,memberId),null);
 assert.equal(f.registers(),1);
});
function executionHold(f){return f.execution.reserve({projectKey,memberId,generation:1,kind:'instruction',workKey:'owner-message'});}
