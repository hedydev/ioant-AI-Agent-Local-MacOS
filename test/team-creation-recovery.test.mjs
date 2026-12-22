import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamCreationStore} from '../console/team-creation-store.mjs';
import {createTeamCreationRecovery} from '../console/team-creation-recovery.mjs';
test('recovery requires verified completion and project membership',async()=>{
 const store=openTeamCreationStore(':memory:');
 try{
  const r=store.reserve({projectKey:'p',memberId:'m',generation:1,accountId:'a',projectId:'project',payloadDigest:'a'.repeat(64)});
  store.transition('p',r.request_id,{expectedState:'reserved',state:'submitting',verified:true});
  let member=false,complete=false,calls=0;
  const client={
   jobByRequest:async(a,id)=>{calls++;assert.equal(a,'a');assert.equal(id,r.request_id);return {job:{accountId:a,requestId:id,projectId:'project',conversationId:'c',id:'j',projectVerified:true,status:complete?'complete':'uncertain',submitted:true,completionVerified:complete,userMessageId:'u',assistantMessageId:'v'}};},
   runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true}),
   accounts:async()=>({accounts:[{id:'a',profileId:'a',authorized:true,state:'ready'}]}),
   projects:async()=>({projects:[{id:'project'}]}),
   projectConversations:async()=>({projectId:'project',conversations:member?[{id:'c',projectId:'project'}]:[],cursor:null})
  };
  const recover=createTeamCreationRecovery({store,client});
  assert.equal((await recover('p',r.request_id)).state,'submitting');
  complete=true;
  assert.equal((await recover('p',r.request_id)).state,'submitting');
  member=true;
  assert.equal((await recover('p',r.request_id)).conversation_id,'c');
  assert.equal((await recover('p',r.request_id)).state,'complete');
  assert.equal(calls,3);
 }finally{store.close();}
});
test('model pre-submit failure is retryable only with exact negative proof, then archived under original request',async()=>{
 const ids={projectKey:'fixture',memberId:'employee',generation:2,accountId:'account',projectId:'g-p-'+'b'.repeat(32),payloadDigest:'a'.repeat(64)};
 const store=openTeamCreationStore(':memory:');
 try{
  const r=store.reserve(ids);store.transition(ids.projectKey,r.request_id,{expectedState:'reserved',state:'submitting',verified:true});
  const base={id:'old-job',accountId:ids.accountId,projectId:ids.projectId,requestId:r.request_id,status:'error',errorCode:'MODEL_FAMILY_UNAVAILABLE',submissionAttempted:false,submitted:false};
  let job={...base,submissionAttempted:true};
  const recover=createTeamCreationRecovery({store,client:{jobByRequest:async()=>({job})}});
  assert.equal((await recover(ids.projectKey,r.request_id)).state,'submitting');
  assert.throws(()=>store.archiveUnsubmitted(ids.projectKey,r.request_id),/not_eligible/);
  job={...base,requestId:'wrong'};assert.equal((await recover(ids.projectKey,r.request_id)).state,'submitting');
  job={...base,conversationId:'old-chat'};assert.equal((await recover(ids.projectKey,r.request_id)).state,'submitting');
  job=base;assert.equal((await recover(ids.projectKey,r.request_id)).state,'not_submitted');
  assert.equal(store.archiveUnsubmitted(ids.projectKey,r.request_id).request_id,r.request_id);
  const next=store.reserve(ids);assert.notEqual(next.request_id,r.request_id);
  assert.throws(()=>store.archiveUnsubmitted(ids.projectKey,r.request_id),/creation_not_found/);
 }finally{store.close();}
});
