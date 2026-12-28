import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createOwnerWorkChat,openOwnerWorkChat} from '../console/team-owner-work-chat.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {parseOwnerDmAttachments} from '../console/team-owner-dm-attachments.mjs';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';

function fixture(t,{delay=false,busy=false,attachmentScope=false,attachmentCapability=false,closed=false,guarded=false,uncertain=false,ordinary=false}={}){
 const projectKey='ai-team-lab',accountId=randomUUID(),conversationId=randomUUID(),projectId='g-p-'+'a'.repeat(32);
 const scope={projectKey,accountId,projectId};
 const member={id:'dev-a',role:'developer',name:'Dev A',session_key:conversationId,state:'idle',generation:1};
 const store=openOwnerWorkChat(':memory:'),execution=openEmployeeExecution(':memory:');
 t.after(()=>{store.close();execution.close();});
 const requests=[];let lost=false,mismatch=false,allowed=true,sent,attachmentProof="exact";
 const data=()=>({job:{id:randomUUID(),accountId,projectId,conversationId:mismatch?randomUUID():conversationId,requestId:sent.requestId,
  projectVerified:true,completionVerified:true,status:'complete',submitted:true,userMessageId:'user',assistantMessageId:'assistant',assistantText:'已收到',model:{actualModelSlug:'instant_fallback'},submittedAt:1234,assistantMessageCreatedAt:1240,...(sent.attachments?{
   attachmentsVerified:attachmentProof!=='missing',
   attachmentCount:sent.attachments.length,
   attachmentsAccepted:attachmentProof==='wrong'?[]:parseOwnerDmAttachments(sent.attachments).manifest
 }: {})}});
 const client={
  runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{modelModeSelection:true,modelModes:['instant'],verifiedCompletion:true,persistentRequestIds:true,jobReconciliation:true,ownerDmAttachmentsV1:attachmentCapability,targetBoundSubmit:guarded,serializedBrowserOperations:guarded,committedNavigation:guarded,singleActiveGeneration:guarded,safeStartupConversationRecovery:guarded}}),
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]}),
  projects:async()=>({projects:[{id:projectId}]}),
  projectConversations:async()=>({projectId,conversations:[{id:conversationId,projectId}],cursor:null}),
  activeJob:async()=>closed?{job:null,uncertainJob:uncertain,runtime:{known:false,active:false,matchesConversation:false,state:'unknown'},sendAdmission:{state:'eligible',browserCheckOnSubmit:true}}:({runtime:{known:true,state:busy?'busy':'idle'}}),
  async postOwnerWorkChat(request){requests.push(request);sent=request;if(lost)throw Error('lost_ack');return delay?{job:{...data().job,status:'streaming',completionVerified:false}}:data();},
  async postOwnerWorkChatAttachments(request){
   requests.push(request);sent=request;
   if(lost)throw Error('lost_ack');
   return data();
  },
  jobByRequest:async(a,r)=>{assert.equal(a,accountId);assert.equal(r,sent.requestId);return data();}
 };
 const chatRegistry={get:(p,id)=>p===projectKey&&id===conversationId?{member_id:member.id,generation:1,state:'pending_verification'}:null,
  verification:()=>({account_id:accountId,generation:1}),listProjects:()=>[{project_key:projectKey,provider_project_id:projectId}]};
 let ordinaryState='sent',ordinaryCalls=0,ordinaryReads=0,ordinarySelected=ordinary,ordinaryReply='ordinary exact reply',observedReads=0,reviewReads=0;
 const ordinaryResult=(s,requestId)=>({state:ordinaryState,receipt:{requestId,profileId:s.accountId,conversationId:s.conversationId,projectId:s.projectId,eligibleForAutomation:ordinaryState==='complete',modelVerified:true,reply:ordinaryReply,updatedAt:2000,submitted:ordinaryState!=='not_submitted'}});
 const ordinaryNodeRoute={available:()=>true,submit:async(s,{requestId})=>{ordinaryCalls++;return ordinaryResult(s,requestId);},inspect:async(s,requestId)=>{ordinaryReads++;return ordinaryResult(s,requestId);},reconcileObserved:async(s,requestId)=>{observedReads++;return {state:'observed_complete',receipt:{...ordinaryResult(s,requestId).receipt,eligibleForAutomation:false,verifiedCompletion:true,submitted:true,userTurnSource:'observed_ui',replyTurnSource:'observed_ui'}};},reviewObserved:async(s,requestId)=>{reviewReads++;return {state:'observed_reviewed',receipt:{...ordinaryResult(s,requestId).receipt,modelVerified:false,modelMode:'instant',eligibleForAutomation:false,verifiedCompletion:true,submitted:true,userTurnSource:'observed_ui',replyTurnSource:'observed_ui'}};}};
 const api=createOwnerWorkChat({ordinaryNodeRoute,selectOrdinaryForScope:()=>ordinarySelected,client,scopes:[scope],store,chatRegistry,members:{get:()=>member},execution,allowAttachments:async()=>attachmentScope&&allowed,allowed:async p=>p===projectKey&&allowed});
 const input={memberId:member.id,expectedGeneration:1,messageId:randomUUID(),body:'你负责哪个模块？'};
 return {api,input,member,projectKey,requests,execution,store,scope,conversationId,ordinaryState:v=>{ordinaryState=v;},ordinaryReply:v=>{ordinaryReply=v;},ordinarySelected:v=>{ordinarySelected=v;},ordinaryCalls:()=>ordinaryCalls,ordinaryReads:()=>ordinaryReads,observedReads:()=>observedReads,reviewReads:()=>reviewReads,lost:v=>{lost=v;},mismatch:v=>{mismatch=v;},allowed:v=>{allowed=v;},attachmentProof:v=>{attachmentProof=v;}};
}
test('formal employee DM verifies real registry shape, sends once, and records provider times',async t=>{
 const f=fixture(t);
 assert.equal(await f.api.availability(f.projectKey,'dev-a',1),true);
 const r=await f.api.send(f.projectKey,f.input);
 assert.equal(r.state,'complete');assert.equal(r.reply,'已收到');assert.equal(r.repliedAt,1240);
 assert.deepEqual(await f.api.readIncidentReceipt(f.projectKey,f.input),{id:r.id,memberId:'dev-a',generation:1,state:'complete'});
 const source={provider:'chatgpt',adapter:'chatdock',format:'markdown',model:'instant_fallback'};
 assert.deepEqual(r.replySource,source);
 assert.deepEqual((await f.api.list(f.projectKey,f.input)).messages[0].replySource,source);
 assert.match(f.requests[0].text,/发件人：项目负责人[\s\S]*收件人：Dev A/);
 assert.equal((await f.api.send(f.projectKey,f.input)).id,r.id);assert.equal(f.requests.length,1);
 await assert.rejects(f.api.send(f.projectKey,{...f.input,body:'changed'}),/request_conflict/);
 await assert.rejects(f.api.promotionSource(f.projectKey,f.input),/promotion_not_allowed/);
});
test('unknown result cannot be resent; only an exact readback settles it',async t=>{
 const f=fixture(t);f.lost(true);
 const uncertain=await f.api.send(f.projectKey,f.input);
 assert.equal(uncertain.state,'uncertain');assert.equal(uncertain.replySource,undefined);
 f.mismatch(true);
 assert.equal((await f.api.reconcileOriginal(f.projectKey,f.input)).state,'uncertain');
 assert.equal((await f.api.send(f.projectKey,f.input)).state,'uncertain');
 f.mismatch(false);
 assert.equal((await f.api.reconcileOriginal(f.projectKey,f.input)).state,'complete');
 assert.equal(f.requests.length,1);
});
test('pending accepted work stays reserved for its member until verified receipt',async t=>{
 const f=fixture(t,{delay:true});
 assert.equal((await f.api.send(f.projectKey,f.input)).state,'sending');
 assert.equal(f.execution.active(f.projectKey,f.member.id).state,'running');
 assert.equal((await f.api.reconcile(f.projectKey,f.input)).state,'complete');
 assert.equal(f.execution.active(f.projectKey,f.member.id),null);
});
test('busy, cross-project, changed employee generation, and revoked policy never send',async t=>{
 const f=fixture(t,{busy:true});
 await assert.rejects(f.api.send('another-project',f.input),/scope_denied/);
 await assert.rejects(f.api.send(f.projectKey,{...f.input,expectedGeneration:2}),/binding_changed/);
 assert.equal((await f.api.send(f.projectKey,f.input)).state,'not_sent');
 f.allowed(false);await assert.rejects(f.api.list(f.projectKey,f.input),/scope_denied/);
 assert.equal(f.requests.length,0);
});
test('recovery of pre-send crash never starts a new provider job',async t=>{
 const f=fixture(t);
 f.store.create({...f.scope,memberId:f.member.id,generation:1,conversationId:f.conversationId,memberName:'Dev A',role:'developer'},f.input.messageId,f.input.body,'项目负责人');
 f.execution.reserve({projectKey:f.projectKey,memberId:f.member.id,generation:1,kind:'instruction',workKey:'owner-chat:'+f.input.messageId});
 assert.equal((await f.api.reconcileOriginal(f.projectKey,f.input)).state,'queued');
 assert.equal(f.execution.active(f.projectKey,f.member.id).state,'reserved');
 assert.equal((await f.api.reconcile(f.projectKey,f.input)).state,'not_sent');
 assert.equal(f.execution.active(f.projectKey,f.member.id),null);
 assert.equal(f.requests.length,0);
});
test('dedicated provider capability rejects wrong account or project before any network call',async()=>{
 const accountId=randomUUID(),projectId='g-p-'+'a'.repeat(32);let observed=0;
 const options={token:'test-provider-token',ownerWorkChatWriteScopes:[{accountId,projectId}],fetchImpl:async(url,opts)=>{
  observed++;
  assert.equal(new URL(url).searchParams.get('accountId'),accountId);
  assert.equal(JSON.parse(opts.body).modelMode,'instant');
  return new Response(JSON.stringify({job:{}}));
 }};
 const api=createChatDockClient(options);
 assert.throws(()=>api.postOwnerWorkChat({accountId,projectId:'g-p-'+'b'.repeat(32),conversationId:randomUUID(),requestId:randomUUID(),text:'test'}),/scope_mismatch/);
 assert.equal(observed,0);
 await api.postOwnerWorkChat({accountId,projectId,conversationId:randomUUID(),requestId:randomUUID(),text:'test'});assert.equal(observed,1);
 assert.equal(createChatDockClient({token:'test-provider-token'}).postOwnerWorkChat,undefined);
});


const sample=(name='检查.txt',body='hello')=>({name,mime:'text/plain',size:Buffer.byteLength(body),dataBase64:Buffer.from(body).toString('base64')});
test('file transport is default off and cannot degrade into a text send',async t=>{
 const f=fixture(t);
 await assert.rejects(f.api.sendAttachments(f.projectKey,{...f.input,attachments:[sample()]}),/attachments_disabled/);
 const g=fixture(t,{attachmentScope:true});
 assert.equal((await g.api.sendAttachments(g.projectKey,{...g.input,attachments:[sample()]})).state,'not_sent');
 assert.equal(f.requests.length+g.requests.length,0);
});
test('file batch is same-turn, validated, durable by manifest, and immutable on retry',async t=>{
 const f=fixture(t,{attachmentScope:true,attachmentCapability:true});
 const file=sample(),message={...f.input,attachments:[file]};
 const r=await f.api.sendAttachments(f.projectKey,message);
 assert.equal(r.state,'complete');assert.equal(r.attachmentsVerified,true);
 assert.deepEqual(r.attachments,[{name:file.name,mime:file.mime,size:file.size}]);
 assert.deepEqual(f.requests[0].attachments,[file]);
 const record=f.store.get(f.projectKey,r.id);
 assert.ok(!JSON.stringify(record).includes(file.dataBase64));
 assert.equal((await f.api.sendAttachments(f.projectKey,message)).id,r.id);
 await assert.rejects(f.api.sendAttachments(f.projectKey,{...message,attachments:[sample(file.name,'other bytes')]}),/request_conflict/);
 await assert.rejects(f.api.send(f.projectKey,f.input),/request_conflict/);
 assert.equal(f.requests.length,1);
});
test('reply without exact file proof cannot settle; only readback may recover',async t=>{
 const f=fixture(t,{attachmentScope:true,attachmentCapability:true});
 const i={...f.input,attachments:[sample()]};
 f.attachmentProof('wrong');
 assert.equal((await f.api.sendAttachments(f.projectKey,i)).state,'uncertain');
 assert.equal((await f.api.reconcile(f.projectKey,i)).state,'uncertain');
 assert.equal(f.execution.active(f.projectKey,f.member.id).state,'uncertain');
 f.attachmentProof('exact');
 assert.equal((await f.api.reconcile(f.projectKey,i)).state,'complete');
 assert.equal(f.requests.length,1);
});
test('provider file permission is scoped to exact Chat and separate from text',async()=>{
 const accountId=randomUUID(),projectId='g-p-'+'a'.repeat(32),conversationId=randomUUID();
 const scope={accountId,projectId,conversationId};let sent=0;
 const options={token:'fixture',ownerWorkChatWriteScopes:[scope],fetchImpl:async(url,req)=>{
  assert.match(new URL(url).pathname,new RegExp('/'+conversationId+'/messages$'));
  assert.deepEqual(JSON.parse(req.body).attachments,[sample()]);
  sent++;return Response.json({job:{}});
 }};
 assert.equal(createChatDockClient(options).postOwnerWorkChatAttachments,undefined);
 const c=createChatDockClient({...options,ownerDmAttachmentWriteScopes:[scope]});
 const payload={...scope,text:'QA',requestId:randomUUID(),attachments:[sample()]};
 assert.throws(()=>c.postOwnerWorkChatAttachments({...payload,conversationId:randomUUID()}),/scope_mismatch/);
 await c.postOwnerWorkChatAttachments(payload);
 assert.equal(sent,1);
});
test('file MIME, extension, metadata and bytes cannot contradict one another',()=>{
 for(const files of [[sample('../test.txt')],[sample('a.txt'),sample('A.txt')],[{...sample(),mime:'image/png'}],
  [{...sample(),size:1}],[{...sample(),url:'https://example.com'}],[{...sample(),dataBase64:'%%%%'}],
  [sample('camera.mp4')],[{...sample('fake.png'),mime:'image/png'}]])assert.throws(()=>parseOwnerDmAttachments(files),/invalid_attachments/);
});


test('exact registered closed chat uses guarded target navigation, not guessed idle',async t=>{
 const good=fixture(t,{closed:true,guarded:true});assert.equal((await good.api.send(good.projectKey,good.input)).state,'complete');assert.equal(good.requests.length,1);
 const missing=fixture(t,{closed:true});assert.equal((await missing.api.send(missing.projectKey,missing.input)).state,'not_sent');assert.equal(missing.requests.length,0);
 const uncertain=fixture(t,{closed:true,guarded:true,uncertain:true});assert.equal((await uncertain.api.send(uncertain.projectKey,uncertain.input)).state,'not_sent');assert.equal(uncertain.requests.length,0);
});

test('ordinary Profile owner DM keeps route immutable and never falls back to CDP on readback',async t=>{const f=fixture(t,{ordinary:true});assert.equal((await f.api.send(f.projectKey,f.input)).state,'sending');assert.equal(f.ordinaryCalls(),1);assert.equal(f.requests.length,0);assert.equal(f.store.get(f.projectKey,f.input.messageId).ordinary_route,1);f.ordinarySelected(false);f.ordinaryState('complete');const r=await f.api.reconcile(f.projectKey,f.input);assert.equal(r.state,'complete');assert.equal(r.reply,'ordinary exact reply');assert.equal(f.ordinaryReads(),1);assert.equal(f.requests.length,0);assert.equal((await f.api.send(f.projectKey,f.input)).state,'complete');assert.equal(f.ordinaryCalls(),1);});
test('ordinary verified no submission does not leave employee busy',async t=>{const f=fixture(t,{ordinary:true});f.ordinaryState('not_submitted');assert.equal((await f.api.send(f.projectKey,f.input)).state,'not_sent');assert.equal(f.execution.active(f.projectKey,f.member.id),null);assert.equal(f.requests.length,0);});

test('ordinary owner chat stores the complete long verified response, with no retransmission',async t=>{
 const f=fixture(t,{ordinary:true});assert.equal((await f.api.send(f.projectKey,f.input)).state,'sending');
 const reply='方案'.repeat(12096);f.ordinaryReply(reply);f.ordinaryState('complete');
 const r=await f.api.reconcile(f.projectKey,f.input);assert.equal(r.state,'complete');assert.equal(r.reply,reply);assert.equal(f.ordinaryCalls(),1);
});
test('ordinary owner chat does not settle a response exceeding the bounded byte limit',async t=>{
 const f=fixture(t,{ordinary:true});await f.api.send(f.projectKey,f.input);
 f.ordinaryReply('超'.repeat(40001));f.ordinaryState('complete');
 assert.equal((await f.api.reconcile(f.projectKey,f.input)).state,'uncertain');assert.equal(f.ordinaryCalls(),1);
});

test('explicit owner-only observed recovery settles original without a resend or automatic promotion',async t=>{
 const f=fixture(t,{ordinary:true});f.member.role='lead';f.ordinaryState('uncertain');
 assert.equal((await f.api.send(f.projectKey,f.input)).state,'uncertain');assert.equal(f.ordinaryCalls(),1);
 assert.equal((await f.api.reconcileOriginal(f.projectKey,f.input)).state,'uncertain');assert.equal(f.observedReads(),0);
 const complete=await f.api.reconcile(f.projectKey,{...f.input,observeCompleted:true});
 assert.equal(complete.state,'complete');assert.equal(complete.replySource.adapter,'chatdock-observed');assert.equal(f.observedReads(),1);assert.equal(f.ordinaryCalls(),1);
 await assert.rejects(()=>f.api.promotionSource(f.projectKey,f.input),/promotion_not_allowed/);
 assert.equal((await f.api.reconcile(f.projectKey,{...f.input,observeCompleted:true})).state,'complete');assert.equal(f.observedReads(),1);
});

test('explicit unknown-model page review remains non-native and cannot promote Leader reply',async t=>{
 const f=fixture(t,{ordinary:true});f.member.role='lead';f.ordinaryState('uncertain');
 const first=await f.api.send(f.projectKey,f.input);assert.equal(first.state,'uncertain');
 await f.api.reconcileOriginal(f.projectKey,f.input);assert.equal(f.reviewReads(),0);
 const complete=await f.api.reconcile(f.projectKey,{...f.input,reviewUnverified:true});
 assert.equal(complete.state,'complete');assert.deepEqual(complete.replySource,{provider:'chatgpt',adapter:'chatdock-observed',format:'plain',historicalModelVerified:false});
 assert.equal(f.reviewReads(),1);assert.equal(f.ordinaryCalls(),1);
 await assert.rejects(f.api.promotionSource(f.projectKey,f.input),/promotion_not_allowed/);
 assert.equal((await f.api.reconcile(f.projectKey,{...f.input,reviewUnverified:true})).state,'complete');assert.equal(f.reviewReads(),1);
});
