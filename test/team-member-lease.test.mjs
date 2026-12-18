import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamMembers} from '../console/team-members.mjs';
import {openTeamTaskPlan} from '../console/team-task-plan.mjs';
import {openTeamDispatchStore} from '../console/team-dispatch-store.mjs';
import {createTeamMemberLease} from '../console/team-member-lease.mjs';
test('dispatch coordinates member and task reservations with exact identity',()=>{
 const members=openTeamMembers(':memory:'),tasks=openTeamTaskPlan(':memory:'),dispatches=openTeamDispatchStore(':memory:');
 try{
  const projectKey='fixture';
  const m=members.create(projectKey,{name:'Developer'});
  const bound=members.bind(projectKey,m.id,{sessionKey:'session',expectedGeneration:0});
  const t=tasks.create(projectKey,{title:'Fixture',requirements:'Implement fixture',acceptance:['Pass tests']});
  const plan={projectKey,taskId:t.id,memberId:m.id,generation:bound.generation,taskRevision:t.revision};
  const d=dispatches.reserve(plan),scope={...plan,dispatchId:d.id};
  const lease=createTeamMemberLease({members,tasks,dispatches});
  assert.equal(lease.verify(scope),false);
  assert.throws(()=>lease.acquire({...scope,generation:99}),/dispatch_scope_mismatch/);
  assert.equal(lease.acquire(scope).verified,true);
  assert.equal(lease.acquire(scope).verified,true);
  assert.equal(tasks.get(projectKey,t.id).revision,2);
  assert.equal(members.get(projectKey,m.id).dispatch_id,d.id);
  assert.equal(lease.verify(scope),true);
  members.beginReplacement(projectKey,m.id,{expectedGeneration:bound.generation});
  assert.throws(()=>lease.verify(scope),/member_scope_mismatch/);
 }finally{dispatches.close();tasks.close();members.close();}
});
