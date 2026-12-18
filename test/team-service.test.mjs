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
  service=openTeamService({dataRoot:join(root,'data'),workspaceRoot:join(root,'workspaces'),providers,adapters:{
   policy:async p=>({authorized:p===projectKey}),
   resolveRepository:async()=>repo,resolveBase:async()=>base,
   resolveSession:async(s,stores)=>({verified:true,projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionId:stores.members.get(s.projectKey,s.memberId).session_key,provider:'fixture'}),
   health:async(p,stores)=>stores.members.list(p).map(m=>({projectKey:p,memberId:m.id,generation:m.generation,state:m.state,freezeDispatch:false})),
   acquireLeases:async(s,stores,w)=>({workspaceId:w.workspaceId}),
   verifyLeases:async(s,g,stores,w)=>g.workspaceId===w.workspaceId,
   buildContext:async()=>({digest:'a'.repeat(64)}),
   verifyTaskEvidence:async()=>false,withSettlementLock:async(p,id,fn)=>fn(),verifyAcceptance:async()=>false,revokeTaskAccess:async()=>false
  }});
  const {members,tasks}=service.stores;
  const m=members.create(projectKey,{name:'Developer'});
  members.bind(projectKey,m.id,{sessionKey:'fixture-session',expectedGeneration:0});
  const t=tasks.create(projectKey,{title:'Fixture',requirements:'Implement fixture',acceptance:['Pass tests']});
  await assert.rejects(service.tick('other'),/project_not_authorized/);
  await service.tick(projectKey);
  const board=await service.board(projectKey);
  assert.equal(sent.length,1);
  assert.equal(tasks.get(projectKey,t.id).state,'assigned');
  assert.equal(board.dispatches[0].state,'acknowledged');
  assert.equal(board.workspaces[0].state,'active');
  assert.equal(git('status','--porcelain'),'');
  await service.tick(projectKey);
  assert.equal(sent.length,1);
 }finally{if(service)await service.close();rmSync(root,{recursive:true,force:true});}
});
