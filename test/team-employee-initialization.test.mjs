import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamService} from '../console/team-service.mjs';
import {openTeamChatRegistry} from '../console/team-chat-registry.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';

const project='lab',pinned='g-p-'+'a'.repeat(32),chat='aabbccdd-1111-2222-8333-000000000001';
async function fixture(t,{ambiguous=false}={}){
 const root=mkdtempSync(join(tmpdir(),'team-init-'));
 const dataRoot=join(root,'data'),denied=async()=>{throw Error('not_supported');};
 let attempts=0,last=null,wrong=false,scopeOK=true;
 const service=openTeamService({dataRoot,workspaceRoot:join(root,'work'),providers:new Map(),adapters:{
  policy:async p=>({authorized:p===project,paused:true,allowEmployeeInitialization:true,requireOnboarding:true}),
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,
  buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied,
  resolveSessionEvidence:async s=>scopeOK?{...s,verified:true,authorized:true,shared:false}:null,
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
 return {service,input,mark,readiness,attempts:()=>attempts,last:()=>last,wrongScope:v=>{wrong=v;},bindingLost:()=>{scopeOK=false;}};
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
