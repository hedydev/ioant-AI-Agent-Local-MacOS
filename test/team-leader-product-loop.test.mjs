import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {openTeamTaskPlan} from '../console/team-task-plan.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createLeaderDelivery} from '../console/team-leader-delivery.mjs';
import {createLeaderScheduler} from '../console/team-leader-scheduler.mjs';
import {createTeamLeaderTools} from '../console/team-leader-tools.mjs';
import {activateApprovedProductRequest} from '../console/team-product-activation.mjs';
test('simulated product owner to leader to approved task batch',async()=>{
 const requests=openTeamProductRequests(':memory:'),tasks=openTeamTaskPlan(':memory:'),execution=openEmployeeExecution(':memory:');
 const member={id:'lead1',role:'lead',generation:1,state:'idle',session_key:'s'};
 const members={list:()=>[member],get:()=>member};
 const identity={verified:true,projectKey:'alpha',memberId:member.id,generation:1,sessionKey:'s'};
 const tools=createTeamLeaderTools({members,requests,resolveIdentity:async p=>p,authorizeProject:async p=>p==='alpha'});
 const delivery=createLeaderDelivery({requests,execution,resolveRecipient:async()=>({...member,verified:true,projectKey:'alpha',responseIdle:true}),send:async v=>{
  const pending=await tools.call('openclaw_team_product_requests',{},identity);
  assert.equal(pending[0].id,v.requestId);
  await tools.call('openclaw_team_propose_plan',{id:v.requestId,expectedRevision:v.revision,proposal:'Build and verify',plans:[{title:'Build',requirements:'Implement',acceptance:['Pass']},{title:'Verify',requirements:'Test',acceptance:['Pass'],requiredRole:'qa',dependsOn:[0]}]},identity);
  return {completed:true};
 },verifyDelivery:async()=>true,verifyCompletion:async(_l,r)=>r.completed===true});
 const scheduler=createLeaderScheduler({requests,members,execution,delivery,isReady:async()=>true});
 try{
  const r=requests.create('alpha','Feature');
  assert.equal((await scheduler.tick('alpha')).state,'settled');
  assert.equal(requests.get('alpha',r.id).state,'proposed');
  assert.equal(tasks.list('alpha').length,0);
  const approved=requests.decide('alpha',r.id,{expectedRevision:2,approve:true});
  const args={requests,tasks,projectKey:'alpha',requestId:r.id,expectedRevision:approved.revision};
  const batch=activateApprovedProductRequest(args);
  assert.equal(batch.length,2);assert.deepEqual(batch[1].dependencies,[batch[0].id]);
  assert.deepEqual(activateApprovedProductRequest(args),batch);
  assert.equal((await scheduler.tick('alpha')).state,'empty');
 }finally{requests.close();tasks.close();execution.close();}
});
