import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamTaskPlan} from '../console/team-task-plan.mjs';
test('approved batches are atomic, project scoped and replay safe',()=>{
 const store=openTeamTaskPlan(':memory:');
 const plan={title:'Build',requirements:'Implement',acceptance:['Tests pass']};
 const input={requestId:'request1',approvedRevision:3,plans:[plan,{...plan,title:'Verify',requiredRole:'qa',dependsOn:[0]}]};
 try{
  assert.throws(()=>store.createApprovedBatch('alpha',{...input,plans:[plan,{...plan,dependsOn:[1]}]}),/invalid_task_plan/);
  assert.deepEqual(store.list('alpha'),[]);
  const tasks=store.createApprovedBatch('alpha',input);
  assert.deepEqual(tasks[1].dependencies,[tasks[0].id]);
  assert.deepEqual(store.createApprovedBatch('alpha',input),tasks);
  assert.throws(()=>store.createApprovedBatch('alpha',{...input,approvedRevision:4}),/conflict/);
  assert.throws(()=>store.createApprovedBatch('alpha',{...input,plans:[{...plan,title:'Changed'},input.plans[1]]}),/conflict/);
  assert.deepEqual(store.list('beta'),[]);
 }finally{store.close();}
});
