import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createTeamEmployeeInitialization} from '../console/team-employee-initialization.mjs';
import {createOrdinaryChromeOnboardingTransport} from '../console/team-ordinary-chrome-onboarding.mjs';
test('ordinary positive no-submission permits a fresh operation in the same generation; unknown and stale requests do not replay',async t=>{
 const execution=openEmployeeExecution(':memory:');t.after(()=>execution.close());const sess=randomUUID(),digest='b'.repeat(64);
 const member={state:'idle',generation:1,session_key:sess,task_id:null};let ready=false,proof=false,accepted=false,issued=0;const sent=[];
 const packet={digest,employee:{projectKey:'cv',memberId:'lead',generation:1,profileRevision:1}};
 const service=createTeamEmployeeInitialization({members:{get:()=>member},execution,receipts:{get:()=>null,ready:()=>ready,issue:()=>issued++,acknowledge:()=>{ready=true;}},verifyBinding:async()=>true,createPacket:async()=>packet,transport:{
  send:async s=>{sent.push(s);if(!accepted)throw Error('original not submitted');},
  inspect:async s=>accepted?{...s,verified:true,completed:true,acknowledged:true}:null,
  inspectNotSubmitted:async s=>proof&&s.operationId===sent[0].operationId
 }});
 const first=await service.start('cv',{memberId:'lead',generation:1});assert.equal(first.ready,false);assert.equal(sent.length,1);
 await assert.rejects(service.retryUnsubmitted('cv',{memberId:'lead',generation:1,expectedOperationId:first.executionId}),/not_verified/);
 assert.equal(execution.active('cv','lead').id,first.executionId);assert.equal(sent.length,1);
 proof=true;accepted=true;
 const retry=await service.retryUnsubmitted('cv',{memberId:'lead',generation:1,expectedOperationId:first.executionId});
 assert.equal(retry.ready,true);assert.notEqual(retry.executionId,first.executionId);
 assert.equal(execution.get('cv',first.executionId).state,'not_submitted');assert.equal(execution.get('cv',retry.executionId).state,'settled');assert.equal(sent.length,2);assert.equal(sent[0].sessionKey,sent[1].sessionKey);assert.equal(sent[0].digest,sent[1].digest);assert.equal(issued,2);
 assert.equal((await service.reconcile('cv',{memberId:'lead',generation:1})).ready,true);
 await assert.rejects(service.retryUnsubmitted('cv',{memberId:'lead',generation:1,expectedOperationId:first.executionId}),/stale/);assert.equal(sent.length,2);
});
test('bridge no-submit proof binds exact packet, account, project, job, conversation and absent turns',async()=>{
 const profileId=randomUUID(),projectId='g-p-'+'a'.repeat(32),sessionKey=randomUUID(),operationId=randomUUID(),digest='c'.repeat(64),s={projectKey:'cv',memberId:'lead',generation:1,sessionKey,operationId,digest};
 s.packet={digest,employee:{projectKey:'cv',memberId:'lead',generation:1}};const pin={projectKey:'cv',memberId:'lead',generation:1,accountId:profileId,projectId,conversationId:sessionKey};
 let receipt;const route={available:()=>true,submit:async(p,{requestId,text})=>{receipt={state:'not_submitted',submitted:false,verifiedCompletion:false,eligibleForAutomation:false,reply:null,userTurnId:null,replyTurnId:null,requestId,profileId,projectId,conversationId:sessionKey,modelMode:'instant',payloadFingerprint:createHash('sha256').update(JSON.stringify([text.trim(),'instant'])).digest('hex')};return {state:'not_submitted',receipt};},inspect:async()=>({state:receipt.state,receipt})};
 const adapter=createOrdinaryChromeOnboardingTransport({route,resolveScope:()=>pin});
 await assert.rejects(adapter.send(s),/not_confirmed/);
 assert.equal(await adapter.inspectNotSubmitted(s),true);
 for(const [key,bad] of [['submitted',null],['userTurnId','unexpected'],['payloadFingerprint','f'.repeat(64)],['projectId','g-p-'+'d'.repeat(32)],['requestId',randomUUID()],['state','uncertain']]){const old=receipt[key];receipt[key]=bad;assert.equal(await adapter.inspectNotSubmitted(s),false,key);receipt[key]=old;}
 assert.equal(await adapter.inspectNotSubmitted({...s,packet:{...s.packet,changed:true}}),false);
});

test('pending ordinary ACK polling does not activate the browser or race explicit recovery',async t=>{
 const execution=openEmployeeExecution(':memory:');t.after(()=>execution.close());const sessionKey=randomUUID(),digest='d'.repeat(64),member={state:'idle',generation:1,session_key:sessionKey,task_id:null};
 const packet={digest,employee:{projectKey:'cv',memberId:'lead',generation:1,profileRevision:1}};
 let verifications=0,ready=false,accepted=false,peek=0,release,entered;
 const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);const sent=[];
 const service=createTeamEmployeeInitialization({members:{get:()=>member},execution,receipts:{get:()=>null,ready:()=>ready,issue:()=>{},acknowledge:()=>{ready=true;}},verifyBinding:async()=>{verifications++;return true;},createPacket:async()=>packet,transport:{send:async s=>{sent.push(s);if(!accepted)throw Error('not submitted');},inspect:async s=>accepted?{...s,verified:true,completed:true,acknowledged:true}:null,peekAcknowledgement:async()=>{peek++;return false;},inspectNotSubmitted:async()=>{entered();await gate;return true;}}});
 const args={memberId:'lead',generation:1};const first=await service.start('cv',args),baseline=verifications;
 assert.equal((await service.reconcile('cv',args)).ready,false);assert.equal(peek,1);assert.equal(verifications,baseline);
 const retry=service.retryUnsubmitted('cv',{...args,expectedOperationId:first.executionId});await started;
 const during=verifications;assert.equal((await service.reconcile('cv',args)).ready,false);assert.equal(verifications,during);assert.equal(peek,1);
 accepted=true;release();assert.equal((await retry).ready,true);assert.equal(sent.length,2);assert.equal(execution.get('cv',first.executionId).state,'not_submitted');
});
