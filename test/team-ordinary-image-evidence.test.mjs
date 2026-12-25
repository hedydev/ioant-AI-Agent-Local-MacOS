import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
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
 const f=fixture();assert.deepEqual(await f.inspect(f.scope),{state:'delivered',reason:'original_bytes_and_turn_verified',canRetry:false});assert.equal(f.originals(),1);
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
