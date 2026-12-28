import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openProviderNodeLeases} from '../console/team-provider-node-leases.mjs';
const guid=n=>n.toString().padStart(8,'0')+'-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const scope={nodeId:'mac-a',projectKey:'lab',memberId:'a',generation:1,accountId:guid(1),profileId:guid(1),providerProjectId:'g-p-'+'a'.repeat(32),conversationId:guid(2)};
const reserve=(store,id,s=scope)=>store.reserve({requestId:id,scope:s});
const receipt=(id,s=scope)=>({...s,requestId:id,status:'complete',submitted:true,projectVerified:true,completionVerified:true,userMessageId:'user-message',assistantMessageId:'assistant-message'});
test('retry is readback; different scopes for the same request are not accepted',()=>{
 const store=openProviderNodeLeases(':memory:');
 try{
  const r=reserve(store,'request-1');
  assert.deepEqual(reserve(store,'request-1'),{state:'replayed',lease:r.lease});
  assert.throws(()=>reserve(store,'request-1',{...scope,nodeId:'mac-b'}),/scope_conflict/);
  assert.throws(()=>store.markStarting('request-1','different-fence'),/fence_mismatch/);
 }finally{store.close();}
});
test('a second process and a replacement node cannot take an occupied Chat; reboot preserves uncertainty',()=>{
 const tmp=mkdtempSync(join(tmpdir(),'relay-leases-')),db=join(tmp,'pilot.sqlite');
 try{
  const a=openProviderNodeLeases(db),b=openProviderNodeLeases(db);
  const id='old-request',fence=reserve(a,id).lease.leaseId;
  a.markStarting(id,fence);a.markUncertain(id,fence);
  assert.equal(reserve(b,'another-request',{...scope,nodeId:'mac-b',generation:2}).state,'conversation_occupied');
  a.close();b.close();
  const after=openProviderNodeLeases(db,{now:()=>Date.now()+31*86400000});
  try{
   assert.equal(after.inspect(id).state,'needs_reconciliation');
   assert.equal(reserve(after,'another-request').state,'conversation_occupied');
   assert.throws(()=>after.cancelUnsent(id,fence),/invalid_provider_lease_transition/);
   assert.throws(()=>after.settle(id,fence,receipt(id,{...scope,memberId:'wrong'})),/receipt_not_verified/);
   assert.throws(()=>after.settle(id,fence,{...receipt(id),completionVerified:false}),/receipt_not_verified/);
   assert.equal(after.settle(id,fence,receipt(id)).state,'settled');
   assert.equal(reserve(after,'new-request').state,'reserved');
  }finally{after.close();}
 }finally{rmSync(tmp,{recursive:true,force:true});}
});
test('two different conversations can reserve independently, and only never-started work can cancel',()=>{
 const store=openProviderNodeLeases(':memory:');
 try{
  const x=reserve(store,'a');
  const other={...scope,nodeId:'mac-b',conversationId:guid(3)};
  const y=reserve(store,'b',other);assert.equal(y.state,'reserved');
  assert.equal(store.cancelUnsent('a',x.lease.leaseId).state,'not_submitted');
  assert.throws(()=>store.markStarting('a',x.lease.leaseId),/invalid_provider_lease_transition/);
  assert.equal(reserve(store,'c').state,'reserved');
 }finally{store.close();}
});

test('observed completion is explicit, original linked request only, and never native eligible',()=>{
 const store=openProviderNodeLeases(':memory:');try{
  const id=guid(99),pin={...scope,creationRequestId:guid(42),creationPayloadHash:'sha256:'+'a'.repeat(64)},hash='f'.repeat(64);
  const reserved=store.reserve({requestId:id,scope:pin,transport:'ordinary_chrome',payloadHash:hash});
  assert.equal(reserved.state,'reserved');const fence=reserved.lease.leaseId;store.markStarting(id,fence);store.markUncertain(id,fence);
  const r={requestId:id,profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId,payloadFingerprint:hash,state:'complete',submitted:true,verifiedCompletion:true,eligibleForAutomation:false,modelMode:'instant',modelVerified:true,userTurnId:'observed-user',replyTurnId:'observed-reply',userTurnSource:'observed_ui',replyTurnSource:'observed_ui',reply:'exact reply'};
  assert.throws(()=>store.settleOrdinary(id,fence,r),/not_verified/);
  assert.throws(()=>store.settleOrdinaryObserved(id,fence,{...r,conversationId:guid(7)}),/scope_mismatch/);
  assert.throws(()=>store.settleOrdinaryObserved(id,fence,{...r,eligibleForAutomation:true}),/not_verified/);
  assert.equal(store.settleOrdinaryObserved(id,fence,r).state,'settled');
 }finally{store.close();}
});

test('unknown-model human review is distinct from native and known-model receipt',()=>{
 const store=openProviderNodeLeases(':memory:');try{
 const id=guid(100),pin={...scope,creationRequestId:guid(42),creationPayloadHash:'sha256:'+'a'.repeat(64)},hash='f'.repeat(64);
 const rsv=store.reserve({requestId:id,scope:pin,transport:'ordinary_chrome',payloadHash:hash});const fence=rsv.lease.leaseId;store.markStarting(id,fence);store.markUncertain(id,fence);
 const r={requestId:id,profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId,payloadFingerprint:hash,state:'complete',submitted:true,verifiedCompletion:true,eligibleForAutomation:false,modelMode:'instant',modelVerified:false,userTurnId:'observed-user',replyTurnId:'observed-reply',userTurnSource:'observed_ui',replyTurnSource:'observed_ui',reply:'exact reply'};
 assert.throws(()=>store.settleOrdinary(id,fence,r),/not_verified/);
 assert.throws(()=>store.settleOrdinaryObserved(id,fence,r),/not_verified/);
 assert.throws(()=>store.settleOrdinaryObservedReview(id,fence,{...r,modelVerified:true}),/not_verified/);
 assert.throws(()=>store.settleOrdinaryObservedReview(id,fence,{...r,conversationId:guid(3)}),/scope_mismatch/);
 assert.throws(()=>store.settleOrdinaryObservedReview(id,fence,{...r,eligibleForAutomation:true}),/not_verified/);
 assert.equal(store.settleOrdinaryObservedReview(id,fence,r).state,'settled');
 }finally{store.close();}
});
