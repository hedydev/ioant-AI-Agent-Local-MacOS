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
