import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createTeamTaskResponse} from '../console/team-task-response.mjs';
test('task delivery acknowledgment does not release employee response lane',async()=>{
 const execution=openEmployeeExecution(':memory:');
 const t=createTeamTaskResponse({execution,send:async()=>({ack:true}),verifyCompletion:async(_l,r)=>r?.completed===true});
 const scope={projectKey:'p',memberId:'m',generation:1,dispatchId:'d'};
 try{
 assert.deepEqual(await t.send({scope}),{ack:true});
 const lane=execution.active('p','m');
 assert.equal(lane.state,'running');
 assert.throws(()=>execution.reserve({...scope,kind:'message',workKey:'msg'}),/busy/);
 await assert.rejects(t.reconcile('p',lane.id,{ack:true}),/unverified/);
 await t.reconcile('p',lane.id,{completed:true});
 assert.equal(execution.active('p','m'),null);
 }finally{execution.close();}
});
