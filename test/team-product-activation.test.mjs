import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {openTeamTaskPlan} from '../console/team-task-plan.mjs';
import {activateApprovedProductRequest} from '../console/team-product-activation.mjs';
test('activation uses only exact approved persisted plan and is retry safe',()=>{
 const requests=openTeamProductRequests(':memory:'),tasks=openTeamTaskPlan(':memory:');
 try{
  const r=requests.create('alpha','Feature');
  const plans=[{title:'Build',requirements:'Implement',acceptance:['Tests pass']}];
  requests.propose('alpha',r.id,{expectedRevision:1,proposal:'Plan',plans});
  const args={requests,tasks,projectKey:'alpha',requestId:r.id,expectedRevision:3};
  assert.throws(()=>activateApprovedProductRequest(args),/approved_request_required/);
  requests.decide('alpha',r.id,{expectedRevision:2,approve:true});
  assert.throws(()=>activateApprovedProductRequest({...args,expectedRevision:2}),/approved_request_required/);
  assert.throws(()=>activateApprovedProductRequest({...args,projectKey:'beta'}),/approved_request_required/);
  const created=activateApprovedProductRequest(args);
  assert.equal(created[0].title,'Build');
  assert.deepEqual(activateApprovedProductRequest(args),created);
  assert.equal(tasks.list('alpha').length,1);
 }finally{requests.close();tasks.close();}
});
