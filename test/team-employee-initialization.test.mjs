import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamService} from '../console/team-service.mjs';
import {openTeamChatRegistry} from '../console/team-chat-registry.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';

const project='lab',pinned='g-p-'+'a'.repeat(32),chat='aabbccdd-1111-2222-8333-000000000001',next='aabbccdd-1111-2222-8333-000000000002',account='aabbccdd-1111-2222-8333-000000000099';
async function fixture(t,{ambiguous=false,creatorFails=false,durableProof=false}={}){
 const root=mkdtempSync(join(tmpdir(),'team-init-'));
 const dataRoot=join(root,'data'),denied=async()=>{throw Error('not_supported');};
 let attempts=0,last=null,wrong=false,scopeOK=true,revoked=false,created=0,payload=null;
 const service=openTeamService({dataRoot,workspaceRoot:join(root,'work'),providers:new Map(),adapters:{
  policy:async p=>({authorized:p===project,paused:true,allowEmployeeInitialization:true,requireOnboarding:true,allowEmployeeChatCreation:true,allowEmployeeChatReplacement:true,employeeChatAccountId:account}),
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,
  buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied,
  resolveSessionEvidence:async s=>scopeOK?{...s,verified:true,authorized:true,shared:false}:null,
  verifyEmployeeAccessRevoked:async()=>revoked,
  employeeChatCreator:{authorize:async s=>s.project_id===pinned&&s.account_id===account,createConversation:async s=>{
   created++;payload=s;if(creatorFails)throw Error('ambiguous creation');
  }},
  creationClient:{
   runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true}),
   accounts:async()=>({accounts:[{id:account,profileId:account,authorized:true,state:'ready'}]}),
   projects:async()=>({projects:[{id:pinned}]}),
   projectConversations:async()=>({projectId:pinned,cursor:null,conversations:[{id:next,projectId:pinned}]}),
   jobByRequest:async(a,r)=>({job:{id:'job-1',accountId:a,projectId:pinned,requestId:r,conversationId:next,
    projectVerified:true,completionVerified:true,submitted:true,status:'complete',userMessageId:'u',assistantMessageId:'a',...(durableProof?{model:{requestedMode:'instant',selectedMode:'instant',verified:true}}:{})}})
  },
  employeeOnboardingTransport:{
   send:async s=>{attempts++;last=s;if(ambiguous)throw Error('socket disconnected after submit');},
   inspect:async s=>({...s,sessionKey:wrong?'foreign-chat':s.sessionKey,verified:true,completed:true,acknowledged:true})
  }
 }});
 const registry=openTeamChatRegistry(join(dataRoot,'chat-registry.sqlite'));
 t.after(async()=>{registry.close();await service.close();rmSync(root,{recursive:true,force:true});});
 await service.registerProjectType(project,'development');
 const m=await service.createMember(project,{name:'QA',role:'qa'});
 registry.registerProject({projectKey:project,alias:'lab',providerProjectId:pinned,projectName:'Lab'});
 registry.registerChat({projectKey:project,memberId:m.id,memberLabel:'qa',generation:1,
   url:'https://chatgpt.com/g/'+pinned+'/c/'+chat,createdAt:Date.now()});
 const mark=()=>registry.recordVerification(project,chat,{generation:1,verifiedAt:Date.now(),accountId:'fixture'});
 const input={memberId:m.id,chatId:chat,expectedGeneration:0};
 const readiness=async()=>(await service.board(project)).onboarding.find(r=>r.memberId===m.id);
 return {service,input,mark,readiness,registry,created:()=>created,payload:()=>payload,revoke:()=>{revoked=true;},attempts:()=>attempts,last:()=>last,wrongScope:v=>{wrong=v;},bindingLost:()=>{scopeOK=false;}};
}
test('owner-selected verified chat binds, receives the QA guide, and only then becomes ready',async t=>{
 const f=await fixture(t);
 await assert.rejects(f.service.initializeEmployeeChat(project,f.input),/registration_unverified/);
 assert.equal(f.attempts(),0);f.mark();
 const r=await f.service.initializeEmployeeChat(project,f.input);
 assert.equal(r.ready,true);assert.equal((await f.readiness()).ready,true);
 assert.equal(f.last().sessionKey,chat);assert.equal(f.last().packet.roleGuide.role,'qa');
 assert.deepEqual(f.last().packet.employee.permissions,[]);
 assert.equal((await f.service.initializeEmployeeChat(project,f.input)).ready,true);
 assert.equal(f.attempts(),1);
});
test('ambiguous send and wrong-scope proof do not ready the employee or send twice',async t=>{
 const f=await fixture(t,{ambiguous:true});f.mark();
 const keys={memberId:f.input.memberId,generation:1};
 assert.equal((await f.service.initializeEmployeeChat(project,f.input)).phase,'reconciliation_required');
 assert.equal((await f.readiness()).ready,false);
 assert.equal((await f.service.initializeEmployeeChat(project,f.input)).phase,'reconciliation_required');
 f.wrongScope(true);
 assert.equal((await f.service.reconcileEmployeeInitialization(project,keys)).ready,false);
 assert.equal((await f.readiness()).ready,false);
 f.wrongScope(false);
 assert.equal((await f.service.reconcileEmployeeInitialization(project,keys)).ready,true);
 assert.equal(f.attempts(),1);
});
test('untrusted operator or stale binding cannot initialize',async t=>{
 const f=await fixture(t);f.mark();
 const operator=createTeamOperator({service:f.service,authorize:async()=>false});
 await assert.rejects(operator({}, {action:'initializeEmployeeChat',projectKey:project,...f.input}),/operator_access_denied/);
 f.bindingLost();
 await assert.rejects(f.service.initializeEmployeeChat(project,f.input),/session_binding_unverified/);
 assert.equal(f.attempts(),0);
});

test('supported provider creates only once and reconciles the original request before enrollment',async t=>{
 const f=await fixture(t,{creatorFails:true});
 const m=await f.service.createMember(project,{name:'Dev',role:'developer'});
 const c=await f.service.createEmployeeChat(project,{memberId:m.id,expectedGeneration:0});
 assert.equal(c.state,'uncertain');
 const again=await f.service.createEmployeeChat(project,{memberId:m.id,expectedGeneration:0});
 assert.equal(again.state,'complete');assert.equal(again.requestId,c.requestId);
 assert.equal(f.created(),1);assert.equal(f.payload().requestId,c.requestId);
 const e=await f.service.prepareCreatedEmployeeChat(project,c.requestId);
 assert.equal(e.chatId,next);assert.equal(e.authorizationVerified,false);
 await assert.rejects(f.service.initializeEmployeeChat(project,{memberId:m.id,chatId:next,expectedGeneration:0}),/registration_unverified/);
 assert.equal((await f.service.advanceEmployeeChatEnrollment(project,c.requestId)).ready,true);
 assert.equal((await f.service.advanceEmployeeChatEnrollment(project,c.requestId)).ready,true);
 assert.equal(f.attempts(),1);assert.equal(f.created(),1);
});
test('safe rebind requires verified old-access revocation and a fresh acknowledgement',async t=>{
 const f=await fixture(t);f.mark();
 await f.service.initializeEmployeeChat(project,f.input);
 const memberId=f.input.memberId;
 await assert.rejects(f.service.prepareEmployeeChatReplacement(project,{memberId,expectedGeneration:1}),/old_access_unverified/);
 f.revoke();
 const pending=await f.service.prepareEmployeeChatReplacement(project,{memberId,expectedGeneration:1});
 assert.equal(pending.state,'replacement_pending');assert.equal(pending.generation,2);
 assert.equal((await f.readiness()).ready,false);
 await assert.rejects(f.service.initializeEmployeeChat(project,f.input),/binding_invalid/);
 const incoming=await f.service.createEmployeeChat(project,{memberId,expectedGeneration:2});
 const e=await f.service.prepareCreatedEmployeeChat(project,incoming.requestId);
 assert.equal(e.generation,3);
 f.registry.recordVerification(project,next,{accountId:account,generation:3,verifiedAt:Date.now()});
 assert.equal((await f.service.initializeEmployeeChat(project,{memberId,chatId:next,expectedGeneration:2})).ready,true);
 assert.equal((await f.readiness()).generation,3);
 assert.equal(f.attempts(),2);assert.equal(f.created(),1);
});

test('one explicitly approved creation automatically binds and settles the original ACK after lost HTTP response', {timeout:20000},async t=>{
 const f=await fixture(t,{creatorFails:true,ambiguous:true,durableProof:true}),m=await f.service.createMember(project,{name:'Dev',role:'developer'});
 const operator=createTeamOperator({service:f.service,authorize:async()=>true});
 const created=await operator({kind:'local-console'},{action:'createEmployeeChat',projectKey:project,memberId:m.id,expectedGeneration:0,continueEnrollment:true});
 assert.equal(created.state,'uncertain');assert.equal(created.continuation,'pending');
 const expires=Date.now()+15000;
 let ready=false;
 while(Date.now()<expires){
  const b=await f.service.board(project);
  if(b.onboarding.find(r=>r.memberId===m.id)?.ready){ready=true;break;}
  await new Promise(r=>setTimeout(r,100));
 }
 assert.equal(ready,true);assert.equal(f.payload().requestId,created.requestId);
 assert.equal(f.created(),1);assert.equal(f.attempts(),1);assert.equal(f.last().sessionKey,next);
 const completed=(await f.service.listEmployeeChatCreations(project)).find(r=>r.requestId===created.requestId);
 assert.equal(completed.state,'complete');assert.equal(completed.continuation,'done');
});
