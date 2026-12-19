import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamService} from '../console/team-service.mjs';
import {openTeamWorkforceRequests} from '../console/team-workforce-requests.mjs';
import {openTeamOnboardingStore} from '../console/team-onboarding-store.mjs';

test('owner approval materializes only that local unbound employee, without starting dispatch',async t=>{
 const root=mkdtempSync(join(tmpdir(),'team-cycle-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const dataRoot=join(root,'data');
 const denied=async()=>{throw Error('provider_disabled');};
 const service=openTeamService({dataRoot,workspaceRoot:join(root,'workspaces'),providers:new Map(),
  adapters:{policy:async p=>({authorized:p==='lab',paused:true,allowRetirement:true,provisionApprovedStaffing:true}),
   resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,
   buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,
   verifyAcceptance:denied,revokeTaskAccess:denied}});
 const staffing=openTeamWorkforceRequests(join(dataRoot,'staffing.sqlite'));
 try{
  await service.registerProjectType('lab','development');
  const lead=await service.createMember('lab',{name:'Lead',role:'lead'});
  const r=staffing.request('lab',lead.id,{requestKey:'qa',role:'qa',count:1,reason:'isolated verification'});
  const ack=await service.decideStaffing('lab',{id:r.id,approve:true});
  assert.equal(ack.provisioned,1);assert.equal(ack.activation,'local_only');
  const board=await service.board('lab'),added=board.members.find(m=>m.role==='qa');
  assert.equal(added.state,'unbound');assert.equal(board.tasks.length,0);assert.equal(board.scheduler.automatic,false);
  assert.deepEqual((await service.provisionApprovedStaffing('lab',r.id)).created,[]);
  const retired=await service.retireMember('lab',{memberId:added.id,expectedGeneration:added.generation});
  assert.equal(retired.state,'retired');assert.equal((await service.board('lab')).members.length,1);
  await assert.rejects(service.retireMember('other',{memberId:lead.id,expectedGeneration:0}),/employee_retirement_disabled/);
 }finally{staffing.close();await service.close();}
});
test('onboarding acknowledgement is pinned to packet and generation',()=>{
 const store=openTeamOnboardingStore(':memory:');
 try{
  const info={projectKey:'p',memberId:'m',generation:1,profileRevision:0},a='a'.repeat(64),b='b'.repeat(64);
  store.issue(info,a);store.acknowledge(info,a);assert.equal(store.ready('p','m',1,0),true);
  store.issue(info,b);assert.equal(store.ready('p','m',1,0),false);
  assert.throws(()=>store.acknowledge(info,a),/onboarding_receipt_stale/);
  assert.equal(store.ready('p','m',2,0),false);
 }finally{store.close();}
});
