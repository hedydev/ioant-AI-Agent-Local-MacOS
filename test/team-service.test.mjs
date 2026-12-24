import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {openTeamService} from '../console/team-service.mjs';
test('service dispatches a reserved task into an isolated real Git workspace',async()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'team-service-')));
 const repo=join(root,'repo');mkdirSync(repo);
 const git=(...args)=>execFileSync('/usr/bin/git',args,{cwd:repo,encoding:'utf8'}).trim();
 let service;
 try{
  git('init','-b','main');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
  writeFileSync(join(repo,'fixture.txt'),'original');git('add','fixture.txt');git('commit','-m','fixture');
  const base=git('rev-parse','HEAD'),projectKey='fixture';
  const sent=[];
  const providers=new Map([['fixture',{
   capabilities:async()=>({authorized:true,supported:true,unattendedDispatch:true}),
   send:async({session,scope,deliveryKey})=>{sent.push(scope);return {deliveryKey,sessionId:session.sessionId,generation:scope.generation};},
   verifyReceipt:async()=>true
  }]]);
  let revokeAllowed=false;
  const options={dataRoot:join(root,'data'),workspaceRoot:join(root,'workspaces'),providers,adapters:{
   policy:async p=>({authorized:p===projectKey}),
   verifyBinding:async s=>s.sessionKey==='fixture-session',
   resolveRepository:async()=>repo,resolveBase:async()=>base,
   resolveSession:async(s,stores)=>({verified:true,projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionId:stores.members.get(s.projectKey,s.memberId).session_key,provider:'fixture'}),
   health:async(p,stores)=>stores.members.list(p).map(m=>({projectKey:p,memberId:m.id,generation:m.generation,state:m.state,freezeDispatch:false})),
   acquireLeases:async(s,stores,w)=>({workspaceId:w.workspaceId}),
   verifyLeases:async(s,g,stores,w)=>g.workspaceId===w.workspaceId,
   buildContext:async()=>({digest:'a'.repeat(64)}),
   verifyTaskEvidence:async()=>true,withSettlementLock:async(p,id,fn)=>fn(),verifyAcceptance:async()=>true,revokeTaskAccess:async()=>revokeAllowed
  }};
  service=openTeamService(options);
  const {members,tasks,chatCreations}=service.stores;
  const creation=chatCreations.reserve({projectKey,memberId:'pending-employee',generation:1,accountId:'a',projectId:'p',payloadDigest:'a'.repeat(64)});
  const expectedCreation={requestId:creation.request_id,memberId:'pending-employee',generation:1,state:'reserved',updatedAt:creation.updated_at};
  assert.deepEqual(await service.listEmployeeChatCreations(projectKey),[expectedCreation]);
  await assert.rejects(service.listEmployeeChatCreations('other'),/project_not_authorized/);
  const m=await service.createMember(projectKey,{name:'Developer'});
  await assert.rejects(service.bindMember(projectKey,{memberId:m.id,sessionKey:'wrong',expectedGeneration:0}),/session_binding_unverified/);
  const bound=await service.bindMember(projectKey,{memberId:m.id,sessionKey:'fixture-session',expectedGeneration:0});
  assert.equal(bound.state,'idle');assert.equal(Object.hasOwn(bound,'session_key'),false);
  const t=await service.createTask(projectKey,{title:'Fixture',requirements:'Implement fixture',acceptance:['Pass tests']});
  await assert.rejects(service.tick('other'),/project_not_authorized/);
  await service.tick(projectKey);
  const board=await service.board(projectKey);
  assert.deepEqual(board.chatCreations,[expectedCreation]);
  assert.equal(sent.length,1);
  assert.equal(tasks.get(projectKey,t.id).state,'assigned');
  assert.equal(board.dispatches[0].state,'acknowledged');
  assert.equal(board.workspaces[0].state,'active');
  assert.equal(git('status','--porcelain'),'');
  await service.tick(projectKey);
  assert.equal(sent.length,1);
  const next=tasks.create(projectKey,{title:'Next',requirements:'Follow up',acceptance:['Pass tests'],dependencies:[t.id]});
  const d=board.dispatches[0];
  for(const [i,type] of ['task.execution_started','task.review_ready','task.accepted'].entries()){
   service.stores.events.publish({projectKey,eventKey:'fixture-'+i,type,payload:{taskId:t.id,taskRevision:2+i,memberId:m.id,dispatchId:d.id,generation:d.generation,evidenceId:'receipt-'+i}});
  }
  await assert.rejects(service.tick(projectKey),/task_revocation_unverified/);
  assert.equal(sent.length,1);
  await service.close();
  revokeAllowed=true;
  service=openTeamService(options);
  assert.deepEqual(await service.listEmployeeChatCreations(projectKey),[expectedCreation]);
  await service.tick(projectKey);
  assert.equal(service.stores.tasks.get(projectKey,t.id).state,'completed');
  assert.equal(service.stores.dispatches.get(projectKey,d.id).state,'settled');
  assert.equal(service.stores.workspaces.get(projectKey,board.workspaces[0].id).state,'frozen');
  assert.equal(sent.length,2);
  assert.equal(sent[1].taskId,next.id);
  assert.equal(service.stores.tasks.get(projectKey,next.id).state,'assigned');
 }finally{if(service)await service.close();rmSync(root,{recursive:true,force:true});}
});

test('creation reconciliation is scoped, durable and prepares a real registry proposal without binding',async()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'team-creation-service-')));
 const projectKey='fixture',projectId='g-p-'+'a'.repeat(32),conversationId='11111111-2222-3333-4444-555555555555';
 let authorized=true,complete=false,visible=true,calls=0,revokedDuringRead=false,service;
 const denied=async()=>{throw Error('unexpected_execution');};
 const creationClient={
  jobByRequest:async(accountId,requestId)=>{calls++;return {job:{id:'job',accountId,requestId,projectId,conversationId,status:complete?'complete':'uncertain',projectVerified:true,submitted:true,completionVerified:complete,userMessageId:'u',assistantMessageId:'v'}};},
  runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true}),
  accounts:async()=>({accounts:[{id:'a',profileId:'a',authorized:true,state:'ready'}]}),
  projects:async()=>({projects:[{id:projectId}]}),
  projectConversations:async()=>{if(revokedDuringRead)authorized=false;return {projectId,conversations:visible?[{id:conversationId,projectId}]:[],cursor:null};}
 };
 const options={dataRoot:join(root,'data'),workspaceRoot:join(root,'workspaces'),providers:new Map(),adapters:{
  creationClient,policy:async p=>({authorized:authorized&&p===projectKey,paused:true}),
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied
 }};
 try{
  service=openTeamService(options);
  await service.registerProjectType(projectKey,'development');
  await service.registerChatProject(projectKey,{alias:'fixture',providerProjectId:projectId,projectName:'Fixture'});
  const member=await service.createMember(projectKey,{name:'Developer'});
  const other=await service.createMember(projectKey,{name:'Other'});
  const store=service.stores.chatCreations;
  const bad=store.reserve({projectKey,memberId:other.id,generation:1,accountId:'a',projectId:'wrong',payloadDigest:'a'.repeat(64)});
  await assert.rejects(service.reconcileEmployeeChatCreation(projectKey,bad.request_id),/creation_scope_not_authorized/);
  const row=store.reserve({projectKey,memberId:member.id,generation:1,accountId:'a',projectId,payloadDigest:'a'.repeat(64)});
  const id=row.request_id;
  store.transition(projectKey,id,{expectedState:'reserved',state:'submitting',verified:true});
  await assert.rejects(service.reconcileEmployeeChatCreation('other',id),/project_not_authorized/);
  assert.equal(calls,0);
  await assert.rejects(service.prepareCreatedEmployeeChat(projectKey,id),/creation_not_verified/);
  assert.equal((await service.reconcileEmployeeChatCreation(projectKey,id)).state,'submitting');
  complete=true;visible=false;
  assert.equal((await service.reconcileEmployeeChatCreation(projectKey,id)).state,'submitting');
  visible=true;revokedDuringRead=true;
  await assert.rejects(service.reconcileEmployeeChatCreation(projectKey,id),/creation_scope_not_authorized/);
  assert.equal(store.get(projectKey,id).state,'submitting');
  authorized=true;revokedDuringRead=false;
  const recovered=await service.reconcileEmployeeChatCreation(projectKey,id);
  assert.equal(recovered.state,'complete');
  assert.equal(Object.hasOwn(recovered,'account_id'),false);
  assert.equal(Object.hasOwn(recovered,'conversation_id'),false);
  await service.close();service=openTeamService(options);
  assert.equal((await service.reconcileEmployeeChatCreation(projectKey,id)).state,'complete');
  assert.equal(calls,4);
  assert.equal((await service.listEmployeeChatCreations(projectKey)).find(r=>r.requestId===id).state,'complete');
  visible=false;await assert.rejects(service.prepareCreatedEmployeeChat(projectKey,id),/creation_membership_unverified/);
  visible=true;
  const proposal=await service.prepareCreatedEmployeeChat(projectKey,id);
  assert.equal(proposal.url,'https://chatgpt.com/g/'+projectId+'/c/'+conversationId);
  assert.equal(proposal.state,'pending_verification');
  assert.equal(proposal.authorizationVerified,false);
  assert.deepEqual(await service.prepareCreatedEmployeeChat(projectKey,id),proposal);
  assert.equal((await service.listEmployeeChats(projectKey)).length,1);
  assert.equal(service.stores.members.get(projectKey,member.id).state,'unbound');
  assert.equal(service.stores.members.get(projectKey,member.id).session_key,null);
 }finally{if(service)await service.close();rmSync(root,{recursive:true,force:true});}
});
test('confirmed missing employee Chat needs explicit replacement; history survives and enrollment starts only separately',async()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'team-lost-chat-')));
 const projectKey='ai-team-lab',projectId='g-p-'+'a'.repeat(32),old='11111111-2222-3333-4444-555555555555',fresh='11111111-2222-3333-4444-666666666666',accountId='11111111-2222-3333-4444-777777777777';
 let missing=false,requestId=null,createCount=0,ackRequest=null,service,memberId;
 const node='i7-macbook',denied=async()=>{throw Error('unexpected_execution');},active=[];
 const client={runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true}),
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]}),
  projects:async()=>({projects:[{id:projectId}]}),
  projectConversations:async()=>({projectId,cursor:null,conversations:[{id:fresh,projectId}]}),
  jobByRequest:async(a,r)=>({job:{id:'11111111-2222-3333-4444-888888888888',accountId:a,requestId:r,projectId,conversationId:fresh,status:'complete',projectVerified:true,submitted:true,completionVerified:true,userMessageId:'u',assistantMessageId:'v'}})};
 const options={dataRoot:join(root,'data'),workspaceRoot:join(root,'workspace'),providers:new Map(),adapters:{
  creationClient:client,employeeChatCreator:{authorize:async()=>true,createConversation:async p=>{requestId=p.requestId;createCount++;}},
  verifyMissingEmployeeChat:async s=>{assert.equal(s.accountId,accountId);assert.equal(s.conversationId,old);return missing;},
  resolveSessionEvidence:async s=>({...s,authorized:true,verified:true,shared:false}),
  employeeOnboardingTransport:{send:async s=>{ackRequest=s.operationId;},inspect:async s=>({...s,verified:true,completed:true,acknowledged:true})},
  policy:async p=>({authorized:p===projectKey,paused:true,requireOnboarding:true,allowEmployeeChatCreation:true,allowEmployeeInitialization:true,allowLostEmployeeChatReplacement:true,employeeChatAccountId:accountId}),
  providerNodeSelectionEnabled:true,operatorNodeWorkChat:true,providerNodeDirectory:{verifyCandidate:async()=>true,accountMatches:()=>false,verifyMissingCandidate:async(id,s)=>{active.push(id);assert.equal(s.chatId,old);return missing;}},
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied
 }};
 try{
  service=openTeamService(options);
  await service.registerProjectType(projectKey,'development');
  await service.registerChatProject(projectKey,{alias:projectKey,providerProjectId:projectId,projectName:'Fixture'});
  const m=await service.createMember(projectKey,{name:'Synthetic developer',role:'developer'});memberId=m.id;
  const {chatRegistry,members,execution}=service.stores;
  chatRegistry.registerChat({projectKey,memberId,memberLabel:'developer',generation:1,url:'https://chatgpt.com/g/'+projectId+'/c/'+old,createdAt:Date.now()});
  chatRegistry.recordVerification(projectKey,old,{accountId,generation:1,verifiedAt:Date.now()});
  members.bind(projectKey,memberId,{sessionKey:old,expectedGeneration:0});
  const input={memberId,expectedGeneration:1,confirm:true};
  await assert.rejects(service.prepareLostEmployeeChatReplacement(projectKey,{...input,confirm:false}),/confirmation_required/);
  await assert.rejects(service.prepareLostEmployeeChatReplacement(projectKey,input),/not_confirmed/);
  const lane=execution.reserve({projectKey,memberId,generation:1,kind:'instruction',workKey:'fixture'});
  await assert.rejects(service.prepareLostEmployeeChatReplacement(projectKey,input),/requires_idle/);
  execution.transition(projectKey,lane.id,{generation:1,expectedState:'reserved',state:'cancelled',verified:true});
  await service.saveEmployeeProviderNode(projectKey,{memberId,expectedGeneration:1,nodeId:node,expectedRevision:0,workChatEnabled:true});
  missing=true;
  await assert.rejects(service.prepareLostEmployeeChatReplacement(projectKey,input),/default_provider_confirmation_required/);
  assert.deepEqual(await service.prepareLostEmployeeChatReplacement(projectKey,{...input,useDefaultProvider:true}),{memberId,generation:2,state:'replacement_pending',chatCreated:false});
  assert.deepEqual(active,[node]);assert.equal(createCount,0);
  assert.equal(chatRegistry.get(projectKey,old).generation,1);
  assert.equal(chatRegistry.verification(projectKey,old).account_id,accountId);
  const next=await service.createEmployeeChat(projectKey,{memberId,expectedGeneration:2});
  assert.equal(next.requestId,requestId);assert.equal(createCount,1);assert.equal(next.state,'complete');
  const done=await service.advanceEmployeeChatEnrollment(projectKey,requestId);assert.equal(done.ready,true);assert.ok(ackRequest);
  assert.equal(members.get(projectKey,memberId).session_key,fresh);
  assert.equal(members.get(projectKey,memberId).generation,3);
  assert.equal(chatRegistry.get(projectKey,old).generation,1);
 }finally{await service?.close();rmSync(root,{recursive:true,force:true});}
});
test('replacement create, restart recovery and strict onboarding use only persisted i7 scope',async()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'team-selected-lost-chat-'))),p='ai-team-lab',projectId='g-p-'+'b'.repeat(32);
 const primary='11111111-2222-3333-4444-777777777777',accountId='11111111-2222-3333-4444-999999999999',old='11111111-2222-3333-4444-555555555555',fresh='11111111-2222-3333-4444-666666666666';
 const scope={nodeId:'i7',accountId,profileId:accountId,projectId};
 const fail=async()=>{throw Error('primary_must_not_be_used');};let creation,ack,ackText,resultReady=false,offline=false,admission='eligible',service;
 const client={runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{createConversation:true,modelModeSelection:true,modelModes:['instant'],verifiedCompletion:true,persistentRequestIds:true,jobReconciliation:true,sendAdmission:true}}),
  activeJob:async(a,id)=>{assert.equal(a,accountId);assert.equal(id,old);return {sendAdmission:{state:admission}};},
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]}),
  projects:async(a)=>{assert.equal(a,accountId);return {projects:[{id:projectId}]};},
  projectConversations:async(a,pid)=>{assert.equal(a,accountId);assert.equal(pid,projectId);return {projectId,cursor:null,conversations:[{id:fresh,projectId}]};},
  createEnrollmentConversation:async r=>{assert.equal(r.accountId,accountId);assert.equal(r.projectId,projectId);assert.equal(creation,undefined);creation=r.requestId;return {};},
  postEnrollmentMessage:async r=>{assert.equal(r.accountId,accountId);assert.equal(r.conversationId,fresh);assert.equal(ack,undefined);ack=r.requestId;ackText=r.text.match(/ACK-ONBOARDING [a-f0-9-]{36} [a-f0-9]{64}/)?.[0];return {};},
  jobByRequest:async(a,r)=>{assert.equal(a,accountId);assert.ok(r===ack||r===creation);return {job:{id:'11111111-2222-3333-4444-888888888888',accountId,requestId:r,projectId,conversationId:fresh,status:r===ack||resultReady?'complete':'streaming',projectVerified:true,submitted:true,completionVerified:r===ack||resultReady,userMessageId:'u',assistantMessageId:'v',assistantText:r===ack?ackText:'READY'}};}};
 const options={dataRoot:join(root,'data'),workspaceRoot:join(root,'workspace'),providers:new Map(),adapters:{
  creationClient:{jobByRequest:fail},employeeChatCreator:{authorize:fail,createConversation:fail},
  verifyMissingEmployeeChat:async s=>s.accountId===primary&&s.conversationId===old,
  resolveSessionEvidence:fail,employeeOnboardingTransport:{send:fail,inspect:fail},
  policy:async k=>({authorized:k===p,paused:true,requireOnboarding:true,allowEmployeeChatCreation:true,allowEmployeeInitialization:true,allowLostEmployeeChatReplacement:true,employeeChatAccountId:primary}),
  providerNodeSelectionEnabled:true,operatorNodeWorkChat:true,
  providerNodeDirectory:{verifyCandidate:async()=>true, snapshot:async()=>({nodes:[{id:'m1',label:'M1 Pro',state:'verified'},{id:'i7',label:'mac i7',state:offline?'unreachable':'verified'}]}),defaultNodeForAccount:a=>a===primary?'m1':a===accountId?'i7':null, enrollmentTransport:(node,pid,pin)=>!offline&&node==='i7'&&pid===projectId&&(!pin||pin.accountId===accountId&&pin.profileId===accountId)?{scope,client}:null},
  resolveSession:fail,resolveRepository:fail,resolveBase:fail,acquireLeases:fail,verifyLeases:fail,buildContext:fail,health:async()=>[],verifyTaskEvidence:fail,withSettlementLock:fail,verifyAcceptance:fail,revokeTaskAccess:fail}};
 try{
  service=openTeamService(options);await service.registerProjectType(p,'development');await service.registerChatProject(p,{alias:p,providerProjectId:projectId,projectName:'Fixture'});
  const m=await service.createMember(p,{name:'Synthetic developer',role:'developer'}),memberId=m.id;
  service.stores.chatRegistry.registerChat({projectKey:p,memberId,memberLabel:'developer',generation:1,url:'https://chatgpt.com/g/'+projectId+'/c/'+old,createdAt:Date.now()});
  service.stores.chatRegistry.recordVerification(p,old,{accountId:primary,generation:1,verifiedAt:Date.now()});
  service.stores.members.bind(p,memberId,{sessionKey:old,expectedGeneration:0});
  const displayBefore=await service.browserBindingDisplayRows();assert.equal(displayBefore.length,1);assert.equal(displayBefore[0].conversationId,old);assert.equal(displayBefore[0].node,'M1 Pro');
  const args={memberId,expectedGeneration:1,confirm:true};
  await assert.rejects(service.prepareLostEmployeeChatReplacement(p,args),/choose_provider_required/);
  await assert.rejects(service.prepareLostEmployeeChatReplacement(p,{...args,replacementNodeId:'offline'}),/pinned_enrollment_node_unavailable/);
  admission='reconciliation_required';await assert.rejects(service.prepareLostEmployeeChatReplacement(p,{...args,replacementNodeId:'i7'}),/pinned_enrollment_node_reconciliation_required/);
  assert.equal(service.stores.members.get(p,memberId).session_key,old);assert.equal(creation,undefined);admission='eligible';
  const pending=await service.prepareLostEmployeeChatReplacement(p,{...args,replacementNodeId:'i7'});assert.equal(pending.nodeId,'i7');assert.equal(creation,undefined);
  assert.deepEqual(await service.browserBindingDisplayRows(),[]);
  const started=await service.createEmployeeChat(p,{memberId,expectedGeneration:2});assert.equal(started.requestId,creation);assert.notEqual(started.state,'complete');
  await service.close();service=openTeamService(options);assert.deepEqual({...service.stores.members.enrollmentNode(p,memberId,3)},scope);
  offline=true;await assert.rejects(service.reconcileEmployeeChatCreation(p,creation),/pinned_enrollment_node_unavailable/);
  offline=false;resultReady=true;assert.equal((await service.reconcileEmployeeChatCreation(p,creation)).state,'complete');
  assert.equal((await service.advanceEmployeeChatEnrollment(p,creation)).ready,true);
  assert.ok(ack&&ack!==creation);assert.equal(service.stores.members.get(p,memberId).session_key,fresh);assert.equal(service.stores.chatRegistry.verification(p,fresh).account_id,accountId);
  assert.equal(service.stores.chatRegistry.verification(p,old).account_id,primary);
  const displayAfter=await service.browserBindingDisplayRows();assert.equal(displayAfter.length,1);assert.equal(displayAfter[0].conversationId,fresh);assert.equal(displayAfter[0].node,'mac i7');assert.equal(displayAfter[0].generation,3);assert.equal(displayAfter[0].employee,'Synthetic developer');
 }finally{await service?.close();rmSync(root,{recursive:true,force:true});}
});

test('service health reads only exact registered faulted node receipt and preserves simultaneous fence',async()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'team-service-faulted-write-')));
 const p='lab',projectId='g-p-'+'a'.repeat(32),accountId='11111111-1111-4111-8111-111111111111',chatId='22222222-2222-4222-8222-222222222222';
 let service,proof='reconciliation_required',calls=0;
 const denied=async()=>{throw Error('not needed')};
 try{
  service=openTeamService({dataRoot:join(root,'data'),workspaceRoot:join(root,'workspaces'),providers:new Map(),adapters:{
   policy:async x=>({authorized:x===p,paused:true,employeeChatAccountId:accountId}),
   providerNodeDirectory:{snapshot:async()=>({state:'observing',nodes:[{id:'m1',label:'M1',state:'account_unverified',reason:'cdp_disconnected'},{id:'i7',label:'i7',state:'verified'}]}),
    defaultNodeForAccount:id=>id===accountId?'m1':null,
    writeSignal:async(node,scope)=>{assert.equal(node,'m1');assert.deepEqual(scope,{accountId,projectId,chatId});calls++;return {writeState:proof};}},
   chatdockStatus:async()=>({configured:true,reachable:true,compatible:true,accountsChecked:true,ready:false}),
   resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied
  }});
  await service.registerProjectType(p,'development');await service.registerChatProject(p,{alias:p,providerProjectId:projectId,projectName:'Fixture'});
  const member=await service.createMember(p,{name:'Fixture QA',role:'qa'});
  service.stores.chatRegistry.registerChat({projectKey:p,memberId:member.id,memberLabel:'qa',generation:1,url:'https://chatgpt.com/g/'+projectId+'/c/'+chatId,createdAt:Date.now()});
  service.stores.chatRegistry.recordVerification(p,chatId,{accountId,generation:1,verifiedAt:Date.now()});
  service.stores.members.bind(p,member.id,{sessionKey:chatId,expectedGeneration:0});
  await assert.rejects(service.readProviderNodeSignals('other'),/project_not_authorized/);assert.equal(calls,0);
  const out=await service.readProviderNodeSignals(p);
  assert.equal(out.nodes[0].state,'account_unverified');assert.equal(out.nodes[0].reason,'cdp_disconnected');assert.equal(out.nodes[0].writeState,'reconciliation_required');assert.equal(out.nodes[1].state,'verified');assert.equal(calls,1);
  assert.equal(JSON.stringify(out).includes(chatId),false);
 }finally{service?.close();rmSync(root,{recursive:true,force:true});}
});
