import assert from 'node:assert/strict';
import test from 'node:test';
import {originalLeadRequestId as old,retryLeadRequestId as retry,scopedLeadRecovery,verifiedLeadNoSubmit,finalLeadRequestId} from '../scripts/ai-team-lab-recover-lead.mjs';
const projectId='g-p-6b260dd29e9c8191a13dafca05703fcf',conversationId='6b260fb6-0620-83ec-874e-37112b7503e9';
const accountId='aabbccdd-1111-4222-8333-000000000001',scope={accountId,projectId,conversationId};
const initial={...scope,id:'existing',requestId:old,status:'error',errorCode:'COMPOSER_TEXT_MISMATCH',
 submissionAttempted:false,submitted:false,completionVerified:false};
const identity={accountId,providerProjectId:projectId,employees:[{actor:'C',id:'lab-lead',generation:1,conversationId}]};
const packet={memberId:'lab-lead',sessionKey:conversationId,generation:1,operationId:old};
function fixture(patch={}){
 let previous=null,claim=false,calls=[],original={...initial,...patch};
 const subject=scopedLeadRecovery({identity,report:()=>{},claimRetry:()=>!claim&&(claim=true),client:{
  async jobByRequest(_account,request){
   if(request===old)return {job:original};
   if(previous)return {job:previous};
   throw Error('chatdock_http_404');
  },
  async postEnrollmentMessage(input){calls.push(input);throw Error('network response unknown');}
 }});
 const send=()=>subject.client.postEnrollmentMessage({...scope,requestId:old,text:'fixture'});
 return {subject,send,calls,job:v=>{previous=v;}};
}
test('only the exact recorded composer rejection qualifies, not uncertain or attempted delivery',()=>{
 assert.equal(verifiedLeadNoSubmit({job:initial},scope),true);
 for(const patch of [{submissionAttempted:true},{submitted:undefined},{status:'uncertain'},{userMessageId:'u'},
  {projectId:'wrong'},{errorCode:'COMPOSER_DRAFT_PRESENT'},{completionVerified:true}]){
  assert.equal(verifiedLeadNoSubmit({job:{...initial,...patch}},scope),false);
 }
});
test('one exact Lead retry, claimed before sending even when response is unknown',async()=>{
 const x=fixture();
 await assert.rejects(x.subject.recover({...packet,memberId:'lab-developer-a'},x.send),/OPERATION_UNVERIFIED/);
 await assert.rejects(x.subject.recover(packet,x.send),/response unknown/);
 assert.equal(await x.subject.recover(packet,x.send),false);
 assert.deepEqual(x.calls.map(c=>[c.requestId,c.conversationId]),[[retry,conversationId]]);
});
test('readback uses the actual retry ID only when provider completion and scope are verified',async()=>{
 const x=fixture();
 assert.equal(await x.subject.receiptRequestId(packet,scope),old);
 x.job({...scope,id:'retry',requestId:retry,status:'complete',submitted:true,projectVerified:true,
  completionVerified:true,userMessageId:'u',assistantMessageId:'a'});
 assert.equal(await x.subject.receiptRequestId(packet,scope),retry);
 assert.equal(await x.subject.recover(packet,x.send),false);
 assert.equal(x.calls.length,0);
});

test('final recovery requires the independently recorded second no-submit and uses a distinct provider ID',async()=>{
 for(const blocked of [true,false]){
  const calls=[];let final=null;
  const bridge=scopedLeadRecovery({identity,afterDraftCleanup:true,claimRetry:()=>true,client:{
   async jobByRequest(_account,request){
    if(request===old)return {job:initial};
    if(request===retry)return {job:{...initial,requestId:retry,errorCode:'COMPOSER_DRAFT_PRESENT',submissionAttempted:blocked}};
    if(final)return {job:final};
    throw Error('chatdock_http_404');
   },
   async postEnrollmentMessage(p){calls.push(p.requestId);final={...scope,requestId:p.requestId,id:'final',status:'complete',
    projectVerified:true,completionVerified:true,submitted:true,userMessageId:'u',assistantMessageId:'a'};}
  }});
  assert.equal(await bridge.recover(packet,()=>bridge.client.postEnrollmentMessage({...scope,requestId:old,text:'fixture'})),!blocked);
  assert.deepEqual(calls,blocked?[]:[finalLeadRequestId]);
  assert.equal(await bridge.receiptRequestId(packet,scope),blocked?old:finalLeadRequestId);
 }
});
