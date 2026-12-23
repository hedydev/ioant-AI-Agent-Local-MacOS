import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamCreationStore} from '../console/team-creation-store.mjs';
import {createTeamSessionCreation} from '../console/team-session-creation.mjs';
import {createTeamCreationRecovery} from '../console/team-creation-recovery.mjs';
import {createEnrollmentContinuation} from '../console/team-enrollment-continuation.mjs';
import {enrollmentReceiptProbes,advanceProjectEmployeeEnrollment} from '../console/web/team-enrollment-status-ui.js';
const accountId='11111111-1111-4111-8111-111111111111',projectId='g-p-'+'b'.repeat(32),projectKey='fixture',memberId='employee';
test('lost create response and restart recover only original request, wait for scoped proof, and settle once',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'durable-enrollment-')),file=join(dir,'state.sqlite');
 let store=openTeamCreationStore(file);
 try{
  let id,posts=0,ready=false,membership=false,writes=0,checks=0;
  const client={
   jobByRequest:async(a,r)=>{assert.equal(a,accountId);assert.equal(r,id);checks++;return {job:{id:'job',requestId:r,accountId:a,projectId,conversationId:'chat-real',submissionAttempted:true,submitted:true,status:ready?'complete':'streaming',completionVerified:ready,projectVerified:ready,userMessageId:'original',assistantMessageId:'response',model:{requestedMode:'instant',selectedMode:'instant',verified:true}}}},
   runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true}),
   accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]}),
   projects:async()=>({projects:[{id:projectId}]}),
   projectConversations:async()=>({projectId,conversations:membership?[{id:'chat-real',projectId}]:[],cursor:null}),
  };
  const start=createTeamSessionCreation({store,members:{get:()=>({state:'unbound',generation:0,session_key:null,task_id:null})},
    creator:{authorize:async()=>true,createConversation:async p=>{posts++;id=p.requestId;throw Error('connection lost after submission');}},inspection:client,authorizeScope:async()=>true});
  const prior=await start({projectKey,memberId,expectedGeneration:0,accountId,projectId,continueEnrollment:true});
  assert.equal(prior.state,'uncertain');store.close();store=openTeamCreationStore(file);
  const recover=createTeamCreationRecovery({store,client}),worker=createEnrollmentContinuation({store,advance:async r=>{
   assert.equal(r.request_id,id);
   const result=await recover(projectKey,r.request_id);
   if(result.state!=='complete')return;
   assert.equal(result.conversation_id,'chat-real');assert.equal(result.verifiedInstant,true);writes++;return 'done';
  }});
  await Promise.all([worker.poll(),worker.poll()]);
  ready=true;await worker.poll();assert.equal(writes,0);
  membership=true;await worker.poll();await worker.poll();
  assert.equal(posts,1);assert.equal(writes,1);assert.equal(checks,3);assert.equal(store.get(projectKey,id).state,'complete');
 }finally{store.close();rmSync(dir,{recursive:true,force:true});}
});
test('no previously recorded approval means no automatic enrollment',()=>{
 const s=openTeamCreationStore(':memory:');
 try{
  const p=s.reserve({projectKey,memberId,generation:1,accountId,projectId,payloadDigest:'a'.repeat(64)});
  s.transition(projectKey,p.request_id,{expectedState:'reserved',state:'submitting',verified:true});
  assert.equal(s.nextEnrollmentContinuation(),null);
 }finally{s.close();}
});
test('polling resumes after reload by existing creation/ACK receipts; UI opts in only on an explicit create or retry',async()=>{
 const member={id:memberId,generation:1,state:'replacement_pending'};
 const probes=enrollmentReceiptProbes({members:[member,{id:'bound',generation:3,state:'idle',enrollmentStatus:{state:'onboarding_unknown'}}],chatCreations:[{memberId,generation:2,requestId:accountId,state:'submitting'}]});
 assert.deepEqual(probes.map(x=>[x.action,x.input]),[['reconcileEmployeeChatCreation',{requestId:accountId}],['reconcileEmployeeInitialization',{memberId:'bound',generation:3}]]);
 const calls=[],api=async(action,input)=>{calls.push([action,input]);return {state:'submitting'};};
 await advanceProjectEmployeeEnrollment({api,member,action:{label:'create'},stillCurrent:()=>true});
 assert.deepEqual(calls,[['createEmployeeChat',{memberId,expectedGeneration:1,continueEnrollment:true}]]);
});


test('new employee generation has opaque unique creation reference; retry preserves request and original prompt',async()=>{
 const s=openTeamCreationStore(':memory:');const prompts=[];
 try{const client={jobByRequest:async()=>{throw Error('receipt not yet available')}};
 const start=createTeamSessionCreation({store:s,members:{get:()=>({role:'developer',state:'unbound',generation:0,session_key:null,task_id:null})},creator:{authorize:async()=>true,createConversation:async p=>{prompts.push(p.text);throw Error('uncertain')}},inspection:client,authorizeScope:async()=>true});
 const base={projectKey,expectedGeneration:0,accountId,projectId};const a=await start({...base,memberId});await assert.rejects(start({...base,memberId}),/receipt not yet available/);await start({...base,memberId:'other-member'});
 assert.equal(prompts.length,2); assert.match(prompts[0],/Enrollment reference: [a-f0-9]{32}\./);assert.notEqual(prompts[0],prompts[1]);assert.equal(s.list(projectKey).find(x=>x.member_id===memberId).request_id,a.request_id);
 }finally{s.close();}
});
