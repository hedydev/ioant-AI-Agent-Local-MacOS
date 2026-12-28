import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openProjectWorkState} from '../console/team-project-work-state.mjs';
import {openTeamDispatchStore} from '../console/team-dispatch-store.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {openTeamCreationStore} from '../console/team-creation-store.mjs';

test('project stop is persistent, revision fenced and only trusted empty observations settle it',()=>{
 const root=mkdtempSync(join(tmpdir(),'br-workstate-')),file=join(root,'state.sqlite');
 let s=openProjectWorkState(file);try{
  assert.equal(s.read('cv').state,'open');assert.equal(s.read('cv').revision,0);
  assert.equal(s.request('cv',{expectedRevision:0,desired:'stop'}).state,'draining');
  assert.throws(()=>s.request('cv',{expectedRevision:0,desired:'open'}),/conflict/);
  assert.equal(s.settle('cv',1,[{kind:'provider',count:1}]).state,'draining');assert.equal(s.read('other').state,'open');
  s.close();s=openProjectWorkState(file);assert.equal(s.read('cv').state,'draining');assert.deepEqual(s.draining(),['cv']);
  assert.equal(s.settle('cv',1,[]).state,'stopped');
  assert.equal(s.request('cv',{expectedRevision:2,desired:'open'}).state,'open');
  assert.equal(s.settle('cv',1,[]).state,'open');
 }finally{s.close();rmSync(root,{recursive:true,force:true});}
});

test('durable lane and dispatch fences reject new work during drain, preserve prior work',()=>{
 const s=openProjectWorkState(':memory:');
 const d=openTeamDispatchStore(':memory:',{allowNew:s.allowsNew});
 const e=openEmployeeExecution(':memory:',{allowNew:({projectKey})=>s.allowsNew(projectKey)});
 const c=openTeamCreationStore(':memory:',{allowNew:s.allowsNew});
 try{
  const a={projectKey:'cv',memberId:'m',generation:1,taskId:'t',taskRevision:1};
  const pending=d.reserve(a);
  const scope={projectKey:'cv',memberId:'m',generation:1,kind:'task',workKey:'task:'+pending.id};
  const lane=e.reserve(scope);
  const creation={projectKey:'cv',memberId:'m',generation:2,accountId:'abc',projectId:'p',payloadDigest:'a'.repeat(64)};
  const cr=c.reserve(creation);
  s.request('cv',{expectedRevision:0,desired:'stop'});
  assert.equal(d.reserve(a).id,pending.id);assert.equal(e.reserve(scope).id,lane.id);assert.equal(c.reserve(creation).request_id,cr.request_id);
  assert.throws(()=>d.reserve({...a,taskId:'other',memberId:'x'}),/project_work_not_open/);
  assert.throws(()=>e.reserve({...scope,memberId:'x',workKey:'new'}),/project_work_not_open/);
  assert.throws(()=>c.reserve({...creation,memberId:'x'}),/project_work_not_open/);
  assert.equal(d.reserve({...a,projectKey:'other'}).state,'reserved');
  assert.equal(d.transition('cv',pending.id,{expectedState:'reserved',state:'cancelled',generation:1,verified:true}).state,'cancelled');
  assert.equal(e.transition('cv',lane.id,{expectedState:'reserved',state:'cancelled',generation:1,verified:true}).state,'cancelled');
 }finally{c.close();e.close();d.close();s.close();}
});

import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
test('actual BR operator waits for the original employee lane, auto-stops, and resumes without changing bindings',async()=>{
 const root=mkdtempSync(join(tmpdir(),'br-workstate-service-'));
 const policy=async p=>({authorized:p==='cv',paused:true});
 let service;try{
  const truth=async()=>true;
  service=openTeamService({dataRoot:join(root,'data'),workspaceRoot:join(root,'workspaces'),intervalMs:1000,providers:new Map(),adapters:{policy,resolveSession:async()=>null,resolveRepository:async()=>root,resolveBase:async()=>null,acquireLeases:async()=>null,verifyLeases:truth,buildContext:async()=>null,health:async()=>[],verifyTaskEvidence:truth,withSettlementLock:async(p,id,f)=>f(),verifyAcceptance:truth,revokeTaskAccess:truth,verifyBinding:truth}});
  const op=createTeamOperator({service,authorize:async(principal,{projectKey})=>principal?.kind==='local-console'&&projectKey==='cv'});
  const owner={kind:'local-console'},request=(action,fields={})=>op(owner,{projectKey:'cv',action,...fields});
  const m=await service.createMember('cv',{name:'Synthetic Developer'});
  await service.bindMember('cv',{memberId:m.id,sessionKey:'fixture-session',expectedGeneration:0});
  const scope={projectKey:'cv',memberId:m.id,generation:1,kind:'instruction',workKey:'fixture-work'};
  const lane=service.stores.execution.reserve(scope);
  service.stores.execution.transition('cv',lane.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
  assert.equal((await request('setProjectWorkState',{expectedRevision:0,desired:'stop'})).state,'draining');
  assert.equal((await request('getProjectWorkState')).blockers.some(x=>x.kind==='employee'&&x.count===1),true);
  await assert.rejects(request('createTask',{task:{title:'New',requirements:'do it',acceptance:['pass']}}),/project_work_not_open/);
  await assert.rejects(op({kind:'employee'},{projectKey:'cv',action:'setProjectWorkState',desired:'open',expectedRevision:1}),/operator_access_denied/);
  assert.equal(service.stores.members.get('cv',m.id).session_key,'fixture-session');
  service.stores.execution.transition('cv',lane.id,{generation:1,expectedState:'running',state:'settled',verified:true});
  let state;for(let i=0;i<12;i++){state=await request('getProjectWorkState');if(state.state==='stopped')break;await new Promise(r=>setTimeout(r,200));}
  assert.equal(state.state,'stopped');
  assert.equal((await request('setProjectWorkState',{expectedRevision:state.revision,desired:'open'})).state,'open');
  assert.equal(service.stores.members.get('cv',m.id).session_key,'fixture-session');
  assert.equal((await service.board('cv')).hierarchicalExecutionEnabled,false);
 }finally{await service?.close();rmSync(root,{recursive:true,force:true});}
});
