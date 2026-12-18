import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createTeamTaskResponse} from '../console/team-task-response.mjs';
test('completion verifier failure retains uncertain lane',async()=>{
 const execution=openEmployeeExecution(':memory:');
 try{
  let sends=0;
  const response=createTeamTaskResponse({execution,send:async()=>{sends++;return {};},verifyCompletion:async()=>{throw Error('provider_unavailable');}});
  const input={scope:{projectKey:'p',memberId:'m',generation:1,dispatchId:'d'}};
  await assert.rejects(response.send(input),/provider_unavailable/);
  assert.equal(execution.active('p','m').state,'uncertain');
  await assert.rejects(response.send(input),/already_attempted/);
  assert.equal(sends,1);
 }finally{execution.close();}
});
