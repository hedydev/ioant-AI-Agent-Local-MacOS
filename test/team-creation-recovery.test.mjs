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
