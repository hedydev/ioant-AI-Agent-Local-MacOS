import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {openProviderNodeLeases} from '../console/team-provider-node-leases.mjs';
import {createOrdinaryImageEvidenceReader} from '../console/team-ordinary-image-evidence.mjs';
import {createOrdinaryImageTransferRoute} from '../console/team-ordinary-image-transfer-route.mjs';
const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=','base64');
const manifest={name:'proof.png',mime:'image/png',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
function fixture(t){
 const ref={projectKey:'lab',memberId:'dev',generation:2,senderMemberId:'qa',senderGeneration:4};
 const profileId=randomUUID(),conversationId=randomUUID(),projectId='g-p-'+'a'.repeat(32);
 const pin={...ref,nodeId:'m1-ab',profileId,accountId:profileId,conversationId,providerProjectId:projectId,verified:true};
 const requestId=randomUUID(),payload={requestId,text:'Synthetic QA image',artifactId:'qa-image'};
 const userTurnId=randomUUID(),replyTurnId=randomUUID(),fileId='file-qa';
 let allowed=true,clock=100,scope=undefined,submissions=0,uploadCount=0,prepareCount=0,artifactReads=0,originalReads=0,
  failUpload=false,failSubmit=false,settledReceipt=true,artifactChanged=false,wrongTicket=false,changeAfterUpload=false,activePin=pin;
 const identity=s=>({requestId:s.requestId,profileId:s.profileId,projectId:s.providerProjectId,conversationId:s.conversationId});
 const receipt=s=>({...identity(s),createdAt:101,state:settledReceipt?'complete':'streaming',submitted:true,payloadFingerprint:s.fingerprint,
  verifiedCompletion:true,eligibleForAutomation:true,modelMode:'instant',modelVerified:true,userTurnSource:'platform_message',replyTurnSource:'platform_message',
  userTurnId,replyTurnId,attachmentReceipt:{...identity(s),source:'platform_original_file',userTurnId,fileId,count:1,manifest}});
 const evidence=createOrdinaryImageEvidenceReader({resolveBinding:async()=>activePin,capability:async()=>allowed,
  readReceipt:async s=>submissions?receipt(s):null,readOriginal:async(s,file)=>{originalReads++;assert.equal(file.fileId,fileId);return {...identity(s),source:'platform_original_file',fileId,userTurnId,manifest,bytes};},clock:()=>clock+10});
 const leases=openProviderNodeLeases(':memory:',{now:()=>clock,ordinaryImageAdapter:{authorized:()=>allowed,verifyUpload:(_s,r)=>r.proofTag==='fixture-only',readback:evidence}});
 t.after(()=>leases.close());
 const route=createOrdinaryImageTransferRoute({leases,resolvePin:async()=>activePin,allowed:async()=>allowed,clock:()=>clock,
  resolveArtifact:async({pin:p,artifactId})=>{artifactReads++;return {verified:true,artifactId,projectKey:p.projectKey,memberId:p.senderMemberId,generation:p.senderGeneration,bytes,
   manifest:artifactChanged?{...manifest,sha256:'a'.repeat(64)}:manifest,name:manifest.name,mime:manifest.mime,revalidate:async()=>allowed};},
  transportFor:()=>({
   prepare:async s=>{prepareCount++;scope=s;return {...identity(s),profileId:wrongTicket?randomUUID():s.profileId,ready:true,ticketId:'ticket-1',expiresAt:clock+25000};},
   upload:async({scope:s,ticketId,attachment})=>{uploadCount++;assert.equal(leases.inspect(requestId).imagePhase,'upload_intent');assert.equal(ticketId,'ticket-1');assert.deepEqual(Buffer.from(attachment.dataBase64,'base64'),bytes);
    if(failUpload)throw Error('lost upload');
    if(changeAfterUpload)activePin={...pin,generation:3};
    return {...identity(s),fileId,manifest,proofTag:'fixture-only'};},
   submit:async({scope:s,ticketId,fileId:f,text,modelMode})=>{submissions++;assert.equal(leases.inspect(requestId).imagePhase,'submit_intent');assert.equal(ticketId,'ticket-1');assert.equal(f,fileId);assert.equal(text,payload.text);assert.equal(modelMode,'instant');assert.deepEqual(s,scope);
    if(failSubmit)throw Error('lost submission receipt');return {ok:true};}
  })});
 return {ref,payload,route,leases,conversationId,requestId,
  counts:()=>({artifactReads,prepareCount,uploadCount,submissions,originalReads}),
  setAllowed:v=>allowed=v,failUpload:()=>failUpload=true,failSubmit:()=>failSubmit=true,
  setPending:()=>settledReceipt=false,setComplete:()=>settledReceipt=true,wrongArtifact:()=>artifactChanged=true,
  wrongTicket:()=>wrongTicket=true,changeAfterUpload:()=>changeAfterUpload=true};
}
test('isolated image transport real ledger and original-byte reader: exactly one upload, one submit, no retry',async t=>{
 const f=fixture(t);
 assert.equal((await f.route.send(f.ref,f.payload)).state,'delivered');
 assert.deepEqual(f.counts(),{artifactReads:1,prepareCount:1,uploadCount:1,submissions:1,originalReads:1});
 assert.equal((await f.route.send(f.ref,{...f.payload,text:'changed'})).state,'existing');
 assert.equal((await f.route.inspect(f.ref,f.requestId)).state,'delivered');
 assert.equal(f.counts().submissions,1);assert.equal(f.leases.activeForConversation(f.conversationId),false);
});
test('upload error preserves original image intent and conversation fence; never submits or retries',async t=>{
 const f=fixture(t);f.failUpload();
 assert.equal((await f.route.send(f.ref,f.payload)).state,'uncertain');
 assert.equal(f.leases.inspect(f.requestId).imagePhase,'upload_intent');
 assert.equal((await f.route.send(f.ref,f.payload)).state,'existing');
 assert.equal((await f.route.inspect(f.ref,f.requestId)).state,'uncertain');
 assert.equal(f.counts().uploadCount,1);assert.equal(f.counts().submissions,0);assert.equal(f.leases.activeForConversation(f.conversationId),true);
});
test('member rebind after upload blocks actual submit and keeps original unresolved',async t=>{
 const f=fixture(t);f.changeAfterUpload();
 assert.equal((await f.route.send(f.ref,f.payload)).state,'uncertain');
 assert.equal(f.counts().uploadCount,1);assert.equal(f.counts().submissions,0);
 assert.equal((await f.route.inspect(f.ref,f.requestId)).state,'blocked');
 assert.equal(f.leases.activeForConversation(f.conversationId),true);
});
test('unsupported route/manifest/preparation cannot reserve, upload or send',async t=>{
 const no=fixture(t);no.setAllowed(false);
 assert.equal((await no.route.send(no.ref,no.payload)).state,'blocked');assert.equal(no.counts().artifactReads,0);
 const wrong=fixture(t);wrong.wrongArtifact();assert.equal((await wrong.route.send(wrong.ref,wrong.payload)).state,'blocked');assert.equal(wrong.counts().prepareCount,0);
 const bad=fixture(t);bad.wrongTicket();assert.equal((await bad.route.send(bad.ref,bad.payload)).state,'blocked');assert.equal(bad.counts().uploadCount,0);
 for(const f of [no,wrong,bad])assert.equal(f.leases.inspect(f.requestId),null);
});
test('a lost submit acknowledgement can settle only by independently reading original bytes once',async t=>{
 const f=fixture(t);f.failSubmit();
 assert.equal((await f.route.send(f.ref,f.payload)).state,'uncertain');assert.equal(f.leases.inspect(f.requestId).imagePhase,'submit_intent');
 assert.equal((await f.route.inspect(f.ref,f.requestId)).state,'delivered');
 assert.equal(f.counts().submissions,1);assert.equal(f.counts().uploadCount,1);assert.equal(f.counts().originalReads,1);
});
test('known pending reply preserves live lock and allows later exact readback, never resubmission',async t=>{
 const f=fixture(t);f.setPending();
 assert.equal((await f.route.send(f.ref,f.payload)).state,'pending');assert.equal(f.leases.activeForConversation(f.conversationId),true);assert.equal(f.counts().originalReads,0);
 f.setComplete();assert.equal((await f.route.inspect(f.ref,f.requestId)).state,'delivered');assert.equal(f.counts().submissions,1);
});
