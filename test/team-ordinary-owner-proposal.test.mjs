import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';
import {createOwnerLeadProposal} from '../console/team-owner-lead-proposal.mjs';
import {createOrdinaryOwnerProposalTransport} from '../console/team-ordinary-owner-proposal.mjs';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
function fixture(t){
 const p='fixture',id='lead',g=1,session=randomUUID(),account=randomUUID(),project='g-p-'+'a'.repeat(32),creation=randomUUID();
 const member={id,role:'lead',state:'idle',generation:g,session_key:session},scope={projectKey:p,memberId:id,generation:g,sessionKey:session};
 const base={...scope,route:'ordinary_chrome',conversationId:session,accountId:account,projectId:project,writerNodeId:'node1',creationRequestId:creation,creationPayloadHash:'sha256:'+'a'.repeat(64)};
 const requests=openTeamProductRequests(':memory:'),execution=openEmployeeExecution(':memory:');t.after(()=>{requests.close();execution.close()});
 const f={requests,execution,scope,base,member,b:{...base},allowed:true,observed:true,calls:[],inspects:0,output:null,reviewOutput:null,reviewCalls:0,doc:null};
 const route={available:()=>true,submit:async(b,args)=>{assert.equal(b.creationRequestId,creation);f.calls.push(args);return {state:'sent'};},inspect:async()=>{f.inspects++;return f.output;},reviewObserved:async()=>{f.reviewCalls++;return f.reviewOutput;},reconcileObserved:async()=>{f.reviewCalls++;return f.reviewOutput;}};
 f.transport=createOrdinaryOwnerProposalTransport({route,resolveScope:()=>f.b,allowed:async k=>k===p&&f.allowed,observeCreated:async()=>f.observed,execution});
 f.planTransport=createOrdinaryOwnerProposalTransport({route,resolveScope:()=>f.b,allowed:async k=>k===p&&f.allowed,observeCreated:async()=>f.observed,execution,purpose:'plan-review'});
 f.owner=createOwnerLeadProposal({requests,members:{list:()=>[member]},execution,transport:f.transport,stores:{},isReady:()=>true,allowed:async k=>k===p&&f.allowed,readObservedDocument:async()=>f.doc});
 f.args={id:requests.create(p,'Build offline game').id,expectedRevision:1};
 f.complete=(op,extra={})=>({state:'complete',receipt:{requestId:op,profileId:account,projectId:project,conversationId:session,eligibleForAutomation:true,submitted:true,verifiedCompletion:true,modelMode:'instant',modelVerified:true,userTurnId:'user1',userTurnSource:'document_turn',replyTurnId:'reply1',replyTurnSource:'document_turn',reply:JSON.stringify({operationId:op,kind:'proposal',text:'Scope and tests'}),...extra}});
 return f;
}
test('actual ordinary proposal lane only registers native verified text, never approves or creates tasks',async t=>{const f=fixture(t);const a=await f.owner.send(f.scope.projectKey,f.args);assert.equal(a.state,'running');await f.owner.send(f.scope.projectKey,f.args);assert.equal(f.calls.length,1);assert.equal(f.calls[0].requestId,a.operationId);assert.match(f.calls[0].text,/不得批准、派单/);f.output=f.complete(a.operationId);const r=await f.owner.reconcile(f.scope.projectKey,{...f.args,operationId:a.operationId});assert.equal(r.state,'settled');assert.equal(f.requests.get(f.scope.projectKey,f.args.id).state,'proposed');assert.equal(f.requests.get(f.scope.projectKey,f.args.id).task_plan,null);});
test('disabled and uncreated route fail before reservation or send',async t=>{const f=fixture(t);f.allowed=false;await assert.rejects(f.owner.send(f.scope.projectKey,f.args),/denied/);f.allowed=true;f.b.creationRequestId=null;await assert.rejects(f.owner.send(f.scope.projectKey,f.args),/not_ready/);assert.equal(f.calls.length,0);assert.equal(f.execution.active(f.scope.projectKey,f.member.id),null);});
test('observed UI, mismatched account, unknown model and different turn are not native proposal evidence',async t=>{const f=fixture(t);const a=await f.owner.send(f.scope.projectKey,f.args);for(const extra of [{eligibleForAutomation:false},{userTurnSource:'observed_ui',replyTurnSource:'observed_ui'},{profileId:randomUUID()},{modelVerified:false},{replyTurnId:'user1'}]){f.output=f.complete(a.operationId,extra);assert.equal((await f.owner.reconcile(f.scope.projectKey,{...f.args,operationId:a.operationId})).state,'running');assert.equal(f.requests.get(f.scope.projectKey,f.args.id).state,'submitted');}});
test('unrelated historical active lane leaves formal request visibly blocked and untouched',async t=>{const f=fixture(t);const lane=f.execution.reserve({...f.scope,kind:'instruction',workKey:'owner-chat:historic'});f.execution.transition(f.scope.projectKey,lane.id,{generation:1,expectedState:'reserved',state:'running',verified:true});assert.equal(f.owner.status(f.scope.projectKey,f.args.id,1).state,'blocked');assert.equal((await f.owner.send(f.scope.projectKey,f.args)).state,'blocked');assert.equal(f.calls.length,0);assert.equal(f.execution.active(f.scope.projectKey,f.member.id).id,lane.id);});
test('arbitrary lane, stale scope and revoked authorization cannot use the proposal route',async t=>{const f=fixture(t);await assert.rejects(f.transport.send({...f.scope,operationId:randomUUID(),text:'wrong'}),/send_denied/);const a=await f.owner.send(f.scope.projectKey,f.args);f.output=f.complete(a.operationId);f.b.conversationId=randomUUID();assert.equal(await f.transport.inspect({...f.scope,operationId:a.operationId}),null);f.b={...f.base};f.allowed=false;assert.equal(await f.transport.inspect({...f.scope,operationId:a.operationId}),null);assert.equal(f.calls.length,1);});

test('proposal and review purposes cannot cross lanes; three exact native review operations allowed as text only',async t=>{const f=fixture(t),p=f.scope.projectKey,id=f.args.id;assert.equal(f.requests.get(p,id).state,'submitted');for(const k of ['lead-plan:'+id+':2','plan-review:'+id+':2:1','lead-lock:'+id+':2:1:'+'a'.repeat(43),'lead-lock:'+id+':2:1:'+'a'.repeat(43)+':part:1']){const lane=f.execution.reserve({...f.scope,kind:'instruction',workKey:k});f.execution.transition(p,lane.id,{generation:1,expectedState:'reserved',state:'running',verified:true});const s={...f.scope,operationId:lane.id,text:'Scoped review text'};await assert.rejects(f.transport.send(s),/send_denied/);await f.planTransport.send(s);f.output=f.complete(lane.id);assert.equal((await f.planTransport.inspect(s)).verified,true);assert.equal(await f.transport.inspect(s),null);f.execution.transition(p,lane.id,{generation:1,expectedState:'running',state:'settled',verified:true});}assert.equal(f.calls.length,4);assert.equal(f.requests.get(p,id).state,'submitted');const wrong=f.execution.reserve({...f.scope,kind:'instruction',workKey:'owner-chat:'+randomUUID()});f.execution.transition(p,wrong.id,{generation:1,expectedState:'reserved',state:'running',verified:true});await assert.rejects(f.planTransport.send({...f.scope,operationId:wrong.id,text:'no'}),/send_denied/);});

function unsubmitted(f,op,extra={}){
 return {state:'not_submitted',receipt:{state:'not_submitted',requestId:op,profileId:f.base.accountId,projectId:f.base.projectId,conversationId:f.base.conversationId,eligibleForAutomation:false,submitted:false,verifiedCompletion:false,modelMode:'instant',modelVerified:false,userTurnId:'',replyTurnId:'',reply:null,...extra}};
}
test('positive no-submit unlocks formal proposal, retries only on explicit owner send with new id',async t=>{
 const f=fixture(t),p=f.scope.projectKey;const a=await f.owner.send(p,f.args);f.output=unsubmitted(f,a.operationId);
 const first=await f.owner.reconcile(p,{...f.args,operationId:a.operationId});assert.equal(first.state,'not_submitted');assert.equal(f.calls.length,1);assert.equal(f.execution.active(p,f.member.id),null);assert.equal(f.requests.get(p,f.args.id).revision,1);
 const [b,c]=await Promise.all([f.owner.send(p,f.args),f.owner.send(p,f.args)]);assert.equal(b.operationId,c.operationId);assert.notEqual(b.operationId,a.operationId);assert.equal(f.calls.length,2);
 assert.equal(f.execution.get(p,a.operationId).state,'not_submitted');
 f.output=f.complete(b.operationId);assert.equal((await f.owner.reconcile(p,{...f.args,operationId:b.operationId})).state,'settled');
 assert.equal(f.requests.get(p,f.args.id).state,'proposed');assert.equal(f.requests.get(p,f.args.id).task_plan,null);
});
test('ambiguous or mismatching no-submit evidence never releases/permits retry',async t=>{
 const f=fixture(t),p=f.scope.projectKey;const a=await f.owner.send(p,f.args);
 for(const extra of [{submitted:null},{submitted:true},{requestId:randomUUID()},{projectId:'g-p-wrong'},{profileId:randomUUID()},{conversationId:randomUUID()},{userTurnId:'already-submitted'},{verifiedCompletion:true},{eligibleForAutomation:true},{reply:'unexpected'}]){
  f.output=unsubmitted(f,a.operationId,extra);assert.equal((await f.owner.reconcile(p,{...f.args,operationId:a.operationId})).state,'running');
  assert.equal((await f.owner.send(p,f.args)).operationId,a.operationId);
 }
 assert.equal(f.calls.length,1);
});
test('retry limit bounds fresh unsubmitted attempts, no automatic operation',async t=>{
 const f=fixture(t),p=f.scope.projectKey;let previous;
 for(let i=0;i<3;i++){const a=await f.owner.send(p,f.args);assert.notEqual(a.operationId,previous);previous=a.operationId;f.output=unsubmitted(f,a.operationId);const x=await f.owner.reconcile(p,{...f.args,operationId:a.operationId});assert.equal(x.state,i===2?'retry_limit':'not_submitted');}
 assert.equal((await f.owner.send(p,f.args)).state,'retry_limit');assert.equal(f.calls.length,3);assert.equal(f.requests.get(p,f.args.id).revision,1);
});

test('formal plain Markdown protocol keeps human-readable text and exact correlation',async t=>{
 const f=fixture(t),p=f.scope.projectKey;const a=await f.owner.send(p,f.args);
 assert.match(f.calls[0].text,new RegExp('BR-PROPOSAL '+a.operationId+' proposal'));assert.match(f.calls[0].text,/正文不超过1800中文字符/);
 const md='## Scope\n\n- Build offline\n- Test save/load';
 f.output=f.complete(a.operationId,{reply:'BR-PROPOSAL '+a.operationId+' proposal\n\n'+md});
 assert.equal((await f.owner.reconcile(p,{...f.args,operationId:a.operationId})).state,'settled');assert.equal(f.requests.get(p,f.args.id).proposal,md);
});
test('wrong markdown envelope correlation never becomes a proposal',async t=>{
 const f=fixture(t),p=f.scope.projectKey;const a=await f.owner.send(p,f.args);f.output=f.complete(a.operationId,{reply:'BR-PROPOSAL '+randomUUID()+' proposal\n\n## Wrong'});
 await assert.rejects(f.owner.reconcile(p,{...f.args,operationId:a.operationId}),/format_invalid/);assert.equal(f.requests.get(p,f.args.id).state,'submitted');
});

test('explicit human-reviewed observed proposal remains separate from native evidence and requires exact committed artifact',async t=>{
 const f=fixture(t),p=f.scope.projectKey,a=await f.owner.send(p,f.args);
 const text='## Original proposal\n\n'+('Plan and independently verify. '.repeat(180)).trim();
 assert.ok(text.length>3800);
 const reply=JSON.stringify({operationId:a.operationId,kind:'proposal',text}),replyDigest=createHash('sha256').update(reply).digest('hex');
 const documentPath='docs/leader/observed.md',documentCommit='a'.repeat(40),args={...f.args,operationId:a.operationId,replyDigest,documentPath,documentCommit,confirm:true};
 f.reviewOutput={...f.complete(a.operationId,{eligibleForAutomation:false,modelVerified:false,userTurnSource:'observed_ui',replyTurnSource:'observed_ui',reply}),state:'observed_reviewed'};
 f.output={...f.reviewOutput,state:'uncertain'};
 f.doc={path:documentPath,commit:documentCommit,content:'SHA256 '+replyDigest+'\n'+text,redacted:false};
 assert.equal((await f.owner.reconcile(p,{...f.args,operationId:a.operationId})).state,'running');
 await assert.rejects(f.owner.reviewObserved(p,{...args,confirm:false}),/denied/);
 assert.equal(f.reviewCalls,0);
 await assert.rejects(f.owner.reviewObserved(p,{...args,replyDigest:'b'.repeat(64)}),/document_unverified/);
 assert.equal(f.reviewCalls,0);
 f.reviewOutput.receipt.modelVerified=true;
 await assert.rejects(f.owner.reviewObserved(p,args),/reply_unverified/);
 f.reviewOutput.receipt.modelVerified=false;f.doc.content='SHA256 '+replyDigest+'\nwrong';
 await assert.rejects(f.owner.reviewObserved(p,args),/document_mismatch/);
 assert.equal(f.requests.get(p,f.args.id).state,'submitted');
 f.doc.content='SHA256 '+replyDigest+'\n'+text;
 assert.equal((await f.owner.reviewObserved(p,args)).source,'observed_owner_review');
 const row=f.requests.get(p,f.args.id);assert.equal(row.state,'proposed');assert.equal(row.task_plan,null);assert.equal(row.proposal,text);assert.equal(row.proposal_source,'observed_owner_review');
 assert.equal(f.requests.observedProposal(p,f.args.id,2).reply_digest,replyDigest);
 assert.equal(f.execution.get(p,a.operationId).state,'settled');assert.equal((await f.owner.reviewObserved(p,args)).source,'observed_owner_review');assert.equal(f.calls.length,1);
 assert.equal(f.requests.decide(p,f.args.id,{expectedRevision:2,approve:true}).proposal_source,'observed_owner_review');
});

import {createLeadProviderDraft} from '../console/team-lead-provider-draft.mjs';
import {openPlanDraftOperations} from '../console/team-plan-draft-store.mjs';
function leadDraftFixture(t){
 const f=fixture(t),p=f.scope.projectKey;
 f.member.name='Lead';
 f.requests.propose(p,f.args.id,{expectedRevision:1,proposal:'Build offline game and verify'});
 f.requests.decide(p,f.args.id,{expectedRevision:2,approve:true});
 const args={id:f.args.id,requestRevision:3},operations=openPlanDraftOperations(':memory:');t.after(()=>operations.close());
 let proposed=null;const roster=[f.member];
 const draft=createLeadProviderDraft({requests:f.requests,members:{list:()=>roster,get:(_,id)=>roster.find(m=>m.id===id)},execution:f.execution,operations,
  plans:{get:()=>proposed,propose:(p,x)=>{assert.equal(proposed,null);proposed=x;}},transport:f.planTransport,stores:{},isReady:()=>true,record:()=>{}});
 return {...f,p,args,draft,roster,proposed:()=>proposed,backing:f};
}
test('Lead draft exact no-submit frees only original lane; explicit fresh retry accepts native draft',async t=>{
 const f=leadDraftFixture(t),a=await f.draft.send(f.p,f.args);assert.equal(a.state,'running');
 for(const extra of [{profileId:randomUUID()},{submitted:true},{replyTurnId:'existing'},{verifiedCompletion:true},{eligibleForAutomation:true}]){
  f.backing.output=unsubmitted(f,a.operationId,extra);assert.equal((await f.draft.reconcile(f.p,{...f.args,operationId:a.operationId})).state,'running');
 }
 assert.equal(f.calls.length,1);f.backing.output=unsubmitted(f,a.operationId);
 assert.equal((await f.draft.reconcile(f.p,{...f.args,operationId:a.operationId})).state,'not_submitted');
 assert.equal(f.execution.active(f.p,f.member.id),null);assert.equal(f.proposed(),null);
 assert.equal(f.calls.length,1);
 const b=await f.draft.send(f.p,f.args);assert.notEqual(b.operationId,a.operationId);assert.equal(b.state,'running');
 assert.equal((await f.draft.send(f.p,f.args)).operationId,b.operationId);assert.equal(f.calls.length,2);
 f.backing.output=f.complete(b.operationId,{reply:JSON.stringify({operationId:b.operationId,kind:'plan',nodes:[{id:'p',title:'Stage',kind:'phase'},{id:'x',parentId:'p',title:'Draft',kind:'task',memberId:f.member.id,requiredRole:'lead',requirements:'Draft acceptance',acceptance:['Review only'],dependsOn:[]}]})});
 assert.equal((await f.draft.reconcile(f.p,{...f.args,operationId:b.operationId})).outcome,'draft_created');
 assert.equal(f.proposed().sourceOperationId,b.operationId);assert.equal(f.requests.get(f.p,f.args.id).task_plan,null);
});
test('Lead planning no-submit retry limit and distinct invitation proof remain scoped',async t=>{
 const f=leadDraftFixture(t);
 for(let i=0;i<3;i++){const a=await f.draft.send(f.p,f.args);f.backing.output=unsubmitted(f,a.operationId);assert.equal((await f.draft.reconcile(f.p,{...f.args,operationId:a.operationId})).state,i===2?'retry_limit':'not_submitted');}
 assert.equal((await f.draft.send(f.p,f.args)).state,'retry_limit');assert.equal(f.calls.length,3);assert.equal(f.proposed(),null);
 const lane=f.execution.reserve({...f.scope,kind:'instruction',workKey:'plan-review:'+f.args.id+':3:1'});
 f.execution.transition(f.p,lane.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 f.backing.output=unsubmitted(f,lane.id);
 assert.equal((await f.planTransport.inspect({...f.scope,operationId:lane.id})).notSubmitted,true);
 assert.throws(()=>f.execution.recordLeadDraftNotSubmitted(f.p,lane.id,{memberId:f.member.id,generation:1,workKey:lane.work_key,verified:true}),/proof_required/);
});

test('long native blocked reason retained; only changed eligible roster allows a fresh followup',async t=>{
 const f=leadDraftFixture(t),a=await f.draft.send(f.p,f.args),reason='Independent QA needs recovery. '.repeat(85).trim();
 assert(reason.length>1000&&reason.length<4000);
 f.backing.output=f.complete(a.operationId,{reply:JSON.stringify({operationId:a.operationId,kind:'blocked',reason})});
 const result=await f.draft.reconcile(f.p,{...f.args,operationId:a.operationId});
 assert.equal(result.state,'settled');assert.equal(result.outcome,'blocked');assert.equal(result.reason,reason);
 assert.equal((await f.draft.send(f.p,f.args)).operationId,a.operationId);assert.equal(f.calls.length,1);
 f.roster.push({id:'qa-extra',name:'QA',role:'qa',state:'idle',session_key:randomUUID(),generation:1});
 assert.equal(f.draft.status(f.p,f.args).state,'roster_followup_ready');
 const b=await f.draft.send(f.p,f.args);assert.notEqual(b.operationId,a.operationId);assert.equal(f.calls.length,2);
 assert.match(f.calls.at(-1).text,/qa-extra/);assert.equal(f.proposed(),null);
 assert.equal(f.execution.get(f.p,a.operationId).state,'settled');
 assert.equal((await f.draft.send(f.p,f.args)).operationId,b.operationId);
 f.backing.output=f.complete(b.operationId,{reply:JSON.stringify({operationId:b.operationId,kind:'blocked',reason:'dependent work remains blocked'})});
 assert.equal((await f.draft.reconcile(f.p,{...f.args,operationId:b.operationId})).outcome,'blocked');
 assert.equal(f.draft.status(f.p,f.args).state,'settled');
});

test('observed planning receipt is restricted to the exact Lead lock lane and keeps observed provenance',async t=>{
 const f=fixture(t),p=f.scope.projectKey,id=f.args.id;
 const wrong=f.execution.reserve({...f.scope,kind:'instruction',workKey:'plan-review:'+id+':2:1'});
 f.execution.transition(p,wrong.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 assert.equal(await f.planTransport.reviewObserved({...f.scope,operationId:wrong.id}),null);
 f.execution.transition(p,wrong.id,{generation:1,expectedState:'running',state:'settled',verified:true});
 const lane=f.execution.reserve({...f.scope,kind:'instruction',workKey:'lead-lock:'+id+':2:1:'+'a'.repeat(43)+':part:1'});
 f.execution.transition(p,lane.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 f.reviewOutput={...f.complete(lane.id,{eligibleForAutomation:false,modelVerified:false,userTurnSource:'observed_ui',replyTurnSource:'observed_ui',reply:'actual observed revision'}),state:'observed_reviewed'};
 assert.equal(await f.transport.reviewObserved({...f.scope,operationId:lane.id}),null);
 const result=await f.planTransport.reviewObserved({...f.scope,operationId:lane.id});assert.equal(result.source,'observed_owner_review');assert.equal(result.reply,'actual observed revision');assert.equal(result.operationId,lane.id);
});

test('observed revision-draft transport requires exact revised Lead lane and verified original model',async t=>{
 const f=fixture(t),p=f.scope.projectKey,id=f.args.id;
 const wrong=f.execution.reserve({...f.scope,kind:'instruction',workKey:'lead-plan:'+id+':2'});
 f.execution.transition(p,wrong.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 assert.equal(await f.planTransport.reviewObservedRevisionDraft({...f.scope,operationId:wrong.id}),null);assert.equal(f.reviewCalls,0);
 f.execution.transition(p,wrong.id,{generation:1,expectedState:'running',state:'settled',verified:true});
 const lane=f.execution.reserve({...f.scope,kind:'instruction',workKey:'lead-plan:'+id+':2:revise:1'});
 f.execution.transition(p,lane.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 const args={...f.scope,operationId:lane.id};
 const good={...f.complete(lane.id,{eligibleForAutomation:false,modelVerified:true,userTurnSource:'observed_ui',replyTurnSource:'observed_ui',reply:'actual observed revision draft'}),state:'observed_complete'};
 f.reviewOutput={...good,receipt:{...good.receipt,modelVerified:false}};
 assert.equal(await f.planTransport.reviewObservedRevisionDraft(args),null);
 f.reviewOutput={...good,receipt:{...good.receipt,conversationId:randomUUID()}};
 assert.equal(await f.planTransport.reviewObservedRevisionDraft(args),null);
 f.reviewOutput=good;assert.equal(await f.transport.reviewObservedRevisionDraft(args),null);
 const r=await f.planTransport.reviewObservedRevisionDraft(args);assert.equal(r.source,'observed_owner_revision_draft');assert.equal(r.operationId,lane.id);assert.equal(r.verified,undefined);
 assert.equal(await f.planTransport.inspect(args),null);assert.equal(f.calls.length,0);
});

test('Lead lock native not-submitted proof accepts only exact binding and no original user or reply turn',async t=>{
 const f=fixture(t),p=f.scope.projectKey,id=f.args.id;
 const lane=f.execution.reserve({...f.scope,kind:'instruction',workKey:'lead-lock:'+id+':2:1:'+'a'.repeat(43)+':part:1:retry:2'});
 f.execution.transition(p,lane.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 const args={...f.scope,operationId:lane.id};
 f.output=unsubmitted(f,lane.id,{conversationId:randomUUID()});assert.equal(await f.planTransport.inspect(args),null);
 f.output=unsubmitted(f,lane.id,{userTurnId:'actual-user'});assert.equal(await f.planTransport.inspect(args),null);
 f.output=unsubmitted(f,lane.id);assert.equal((await f.planTransport.inspect(args)).notSubmitted,true);
 assert.equal(await f.transport.inspect(args),null);assert.equal(f.calls.length,0);
});
