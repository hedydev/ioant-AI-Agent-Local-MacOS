import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openProviderNodeLeases} from '../console/team-provider-node-leases.mjs';
import {prepareOrdinaryImageEvidence,createOrdinaryImageEvidenceReader} from '../console/team-ordinary-image-evidence.mjs';

// Synthetic 1x1 PNG, never reaches a browser or actual provider.
const dataBase64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=';
const bytes=Buffer.from(dataBase64,'base64');
const image={name:'qa.png',mime:'image/png',size:bytes.length,dataBase64};
function fixture(){
 const profileId=randomUUID(),binding={nodeId:'m1-ab',projectKey:'lab',memberId:'qa',generation:2,accountId:profileId,profileId,providerProjectId:'g-p-'+'a'.repeat(32),conversationId:randomUUID(),senderMemberId:'dev',senderGeneration:1};
 const input={binding,requestId:randomUUID(),text:'isolated image',attachments:[image],reservedAt:100};
 const {scope,wire}=prepareOrdinaryImageEvidence(input);
 const userTurnId=randomUUID(),replyTurnId=randomUUID(),pin={profileId,projectId:binding.providerProjectId,conversationId:binding.conversationId,requestId:scope.requestId};
 const attachmentReceipt={...pin,count:1,source:'platform_original_file',fileId:'file-qa-original',userTurnId,manifest:scope.attachment};
 let receipt={...pin,createdAt:101,state:'complete',submitted:true,payloadFingerprint:scope.fingerprint,verifiedCompletion:true,eligibleForAutomation:true,modelMode:'instant',modelVerified:true,userTurnSource:'platform_message',replyTurnSource:'platform_message',userTurnId,replyTurnId,attachmentReceipt};
 let original={...attachmentReceipt,bytes},current={...binding,verified:true},available=true,reads=0,originals=0,onOriginal=null;
 const inspect=createOrdinaryImageEvidenceReader({resolveBinding:async()=>current,capability:async()=>available,readReceipt:async()=>{reads++;return receipt;},readOriginal:async(s,file)=>{originals++;assert(Object.isFrozen(s));assert(Object.isFrozen(s.attachment));assert(Object.isFrozen(file));assert.equal(file.fileId,attachmentReceipt.fileId);onOriginal?.();return original;},clock:()=>110});
 return {scope,wire,input,inspect,setReceipt:v=>receipt={...receipt,...v},setOriginal:v=>original={...original,...v},setBinding:v=>current={...current,...v},setCapability:v=>available=v,onOriginal:v=>onOriginal=v,reads:()=>reads,originals:()=>originals};
}
test('prepares immutable one-image manifest from actual bytes; text and bytes bind fingerprint',()=>{
 const f=fixture();assert(Object.isFrozen(f.scope));assert(Object.isFrozen(f.scope.attachment));assert.equal(f.scope.attachment.size,bytes.length);
 assert.match(f.scope.attachment.sha256,/^[a-f0-9]{64}$/);assert.equal(f.wire.dataBase64,dataBase64);
 assert.notEqual(prepareOrdinaryImageEvidence({...f.input,text:'other'}).scope.fingerprint,f.scope.fingerprint);
 const changed=Buffer.from(bytes);changed[changed.length-1]^=1;
 assert.notEqual(prepareOrdinaryImageEvidence({...f.input,attachments:[{...image,dataBase64:changed.toString('base64')}]}).scope.fingerprint,f.scope.fingerprint);
});
test('rejects no file, two files, wrong mime, path, noncanonical base64, wrong size, oversized, wrong profile',()=>{
 const f=fixture();
 for(const attachment of [{...image,name:'../qa.png'},{...image,mime:'image/jpeg'},{...image,dataBase64:dataBase64+'='},{...image,size:bytes.length+1},{...image,size:1048577}]){
  assert.throws(()=>prepareOrdinaryImageEvidence({...f.input,attachments:[attachment]}));
 }
 for(const attachments of [[],[image,image]])assert.throws(()=>prepareOrdinaryImageEvidence({...f.input,attachments}));
 assert.throws(()=>prepareOrdinaryImageEvidence({...f.input,binding:{...f.input.binding,accountId:randomUUID()}}));
});
test('no capability or stale binding yields no provider access',async()=>{
 const f=fixture();f.setCapability(false);assert.equal((await f.inspect(f.scope)).reason,'original_file_readback_unavailable');assert.equal(f.reads(),0);
 f.setCapability(true);f.setBinding({generation:3});assert.equal((await f.inspect(f.scope)).reason,'binding_unverified');assert.equal(f.reads(),0);
});
test('ordinary text receipt and UI-only document-turn evidence cannot authorize original file read',async()=>{
 const f=fixture();f.setReceipt({userTurnSource:'document_turn'});
 assert.equal((await f.inspect(f.scope)).reason,'exact_platform_turn_unverified');assert.equal(f.originals(),0);
 const f2=fixture();f2.setReceipt({attachmentReceipt:{source:'ui_chip',name:'qa.png'}});assert.equal((await f2.inspect(f2.scope)).reason,'original_file_receipt_unverified');assert.equal(f2.originals(),0);
});
test('foreign receipt, changed file ID, or forged hash cannot prove delivery',async()=>{
 const f=fixture();f.setReceipt({profileId:randomUUID()});assert.equal((await f.inspect(f.scope)).reason,'receipt_scope_mismatch');assert.equal(f.originals(),0);
 const f2=fixture();f2.setOriginal({fileId:'different'});assert.equal((await f2.inspect(f2.scope)).reason,'original_bytes_mismatch');
 const f3=fixture();const modified=Buffer.from(bytes);modified[10]^=1;f3.setOriginal({bytes:modified});assert.equal((await f3.inspect(f3.scope)).reason,'original_bytes_mismatch');
});
test('only platform original bytes and exact turn receipt produce delivery; never retry',async()=>{
 const f=fixture();const result=await f.inspect(f.scope);assert.equal(result.state,'delivered');assert.equal(result.reason,'original_bytes_and_turn_verified');assert.equal(result.canRetry,false);assert.equal(result.fileId,'file-qa-original');assert.match(result.userTurnId,/^[a-f0-9-]{36}$/);assert.equal(f.originals(),1);
});
test('original uncertain and uploaded-but-not-submitted receipts never release or retry',async()=>{
 const f=fixture();f.setReceipt({state:'uncertain'});assert.deepEqual(await f.inspect(f.scope),{state:'uncertain',reason:'reconcile_original_request',canRetry:false});assert.equal(f.originals(),0);
 const f2=fixture();f2.setReceipt({state:'not_submitted',submitted:false,uploadAttempted:true,submissionAttempted:false,userTurnId:''});assert.equal((await f2.inspect(f2.scope)).state,'unverified');
 f2.setReceipt({uploadAttempted:false});assert.deepEqual(await f2.inspect(f2.scope),{state:'not_submitted',reason:'no_upload_or_submit',canRetry:false});
});
test('revocation during original readback fails closed despite matching bytes',async()=>{
 const f=fixture();f.onOriginal(()=>f.setCapability(false));assert.equal((await f.inspect(f.scope)).reason,'readback_authorization_changed');
 const f2=fixture();f2.onOriginal(()=>f2.setBinding({senderGeneration:2}));assert.equal((await f2.inspect(f2.scope)).reason,'readback_authorization_changed');
});

function imageUploadReceipt(s,fileId='file-qa-original'){
 return {requestId:s.requestId,profileId:s.profileId,projectId:s.providerProjectId,conversationId:s.conversationId,fileId,manifest:s.attachment,proofTag:'verified-fixture'};
}
function imageAdapter(f,extra={}){
 return {authorized:()=>true,verifyUpload:(_s,r)=>r.proofTag==='verified-fixture',readback:f.inspect,...extra};
}
test('image scope keeps linked creation tuple and rejects incomplete pair',()=>{
 const f=fixture(),creationRequestId=randomUUID(),creationPayloadHash='sha256:'+'a'.repeat(64);
 const s=prepareOrdinaryImageEvidence({...f.input,binding:{...f.input.binding,creationRequestId,creationPayloadHash}}).scope;
 assert.equal(s.creationRequestId,creationRequestId);assert.equal(s.creationPayloadHash,creationPayloadHash);
 assert.throws(()=>prepareOrdinaryImageEvidence({...f.input,binding:{...f.input.binding,creationRequestId}}),/scope_invalid/);
});
test('ordinary image adapter is disabled by default, no generic lease can create image transport',()=>{
 const f=fixture(),l=openProviderNodeLeases(':memory:');
 try{
  assert.throws(()=>l.reserveImage(f.scope),/adapter_unavailable/);
  assert.throws(()=>l.reserve({requestId:f.scope.requestId,scope:f.scope,transport:'ordinary_chrome_image',payloadHash:f.scope.fingerprint}),/invalid_provider_lease_transport/);
  assert.equal(l.activeForConversation(f.scope.conversationId),false);
 }finally{l.close();}
});
test('image lease shares conversation lock and strictly requires upload then submit then exact original readback',async()=>{
 const f=fixture(),l=openProviderNodeLeases(':memory:',{ordinaryImageAdapter:imageAdapter(f),now:()=>105});
 try{
  const s=f.scope,id=s.requestId,r=l.reserveImage(s),fence=r.lease.leaseId;
  assert.equal(r.state,'reserved');assert.equal(r.lease.imagePhase,'reserved');
  assert.equal(l.reserveImage(s).state,'replayed');
  assert.equal(l.reserve({requestId:randomUUID(),scope:s}).state,'conversation_occupied');
  assert.throws(()=>l.markStarting(id,fence),/transport_mismatch/);
  assert.throws(()=>l.markImageSubmitIntent(id,fence),/invalid_image_lease_transition/);
  assert.equal(l.markImageUploadIntent(id,fence).imagePhase,'upload_intent');
  assert.throws(()=>l.markImageUploadIntent(id,fence),/invalid_image_lease_transition/);
  assert.throws(()=>l.cancelImageUnsent(id,fence),/invalid_image_lease_transition/);
  assert.throws(()=>l.settleOrdinary(id,fence,{state:'complete'}),/invalid_ordinary_lease_transition/);
  assert.throws(()=>l.recordImageUpload(id,fence,{...imageUploadReceipt(s),proofTag:'unverified'}),/upload_receipt_unverified/);
  assert.throws(()=>l.recordImageUpload(id,fence,{...imageUploadReceipt(s),manifest:{...s.attachment,sha256:'f'.repeat(64)}}),/upload_receipt_unverified/);
  assert.equal(l.recordImageUpload(id,fence,imageUploadReceipt(s)).imagePhase,'upload_verified');
  assert.equal(l.markImageSubmitIntent(id,fence).imagePhase,'submit_intent');
  const settled=await l.reconcileImage(id,fence);
  assert.equal(settled.state,'settled');assert.equal(settled.imagePhase,'delivered');assert.equal(f.originals(),1);
  assert.equal(l.activeForConversation(s.conversationId),false);
 }finally{l.close();}
});
test('restart or second process cannot continue an upload phase or release old uncertain lease',async()=>{
 const f=fixture(),dir=mkdtempSync(join(tmpdir(),'ordinary-image-lease-')),file=join(dir,'db.sqlite');
 const options={ordinaryImageAdapter:imageAdapter(f),now:()=>105};let a,b;
 try{
  a=openProviderNodeLeases(file,options);
  const s=f.scope,id=s.requestId,fence=a.reserveImage(s).lease.leaseId;
  a.markImageUploadIntent(id,fence);a.recordImageUpload(id,fence,imageUploadReceipt(s));
  // Another process cannot advance the write phase even though exact IDs match.
  b=openProviderNodeLeases(file,options);
  assert.equal(b.reserveImage(s).state,'replayed');
  assert.throws(()=>b.markImageSubmitIntent(id,fence),/process_fence_not_live/);
  a.close();a=null;
  assert.equal((await b.reconcileImage(id,fence)).state,'needs_reconciliation');
  assert.equal(b.reserve({requestId:randomUUID(),scope:{...s,nodeId:'other',generation:3}}).state,'conversation_occupied');
  assert.throws(()=>b.cancelImageUnsent(id,fence),/invalid_image_lease_transition/);
 }finally{a?.close();b?.close();rmSync(dir,{recursive:true,force:true});}
});
test('file identity mismatch or revocation retains image writer fence despite synthetic completion',async()=>{
 const f=fixture();let allowed=true;
 const l=openProviderNodeLeases(':memory:',{ordinaryImageAdapter:imageAdapter(f,{authorized:()=>allowed}),now:()=>105});
 try{
  const s=f.scope,id=s.requestId,fence=l.reserveImage(s).lease.leaseId;
  l.markImageUploadIntent(id,fence);l.recordImageUpload(id,fence,imageUploadReceipt(s,'different-file'));
  l.markImageSubmitIntent(id,fence);
  assert.equal((await l.reconcileImage(id,fence)).state,'needs_reconciliation');
  allowed=false;assert.equal((await l.reconcileImage(id,fence)).state,'needs_reconciliation');
  assert.equal(l.activeForConversation(s.conversationId),true);
 }finally{l.close();}
});
