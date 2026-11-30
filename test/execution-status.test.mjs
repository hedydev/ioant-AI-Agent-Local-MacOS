import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,realpath,chmod,rm,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {ProjectExecutionStore} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';
import {currentExecutionStatus} from '../integrations/chatgpt-openclaw/execution-status.mjs';
import {projectExecution} from '../integrations/chatgpt-openclaw/project-execution.mjs';
async function fixture(t){
 const parent=await realpath(await mkdtemp(join(tmpdir(),'execution-status-')));await chmod(parent,0o700);t.after(()=>rm(parent,{recursive:true,force:true}));
 const binding={projectKey:'status-fixture',agentId:'status-fixture'},store=new ProjectExecutionStore(binding,{parent});
 const input={operation_id:'status_operation_0001',action:'repository_task',conversation_key:'status_conversation_0001',expected_commit:'a'.repeat(40),task_file:'.openclaw/tasks/check.json',workspace_mode:'current'};
 return {binding,store,input};
}
test('full-queue response names actual owner and later reads expose freed capacity',async t=>{
 const c=await fixture(t);const options={...c,policy:async()=>({action:'repository_task'}),launch:async()=>{}};
 assert.equal((await currentExecutionStatus(c.store)).state,'idle');
 await projectExecution('openclaw_project_execute',c.input,options);
 await projectExecution('openclaw_project_execute',{...c.input,operation_id:'status_operation_0002'},options);
 await projectExecution('openclaw_project_execute',{...c.input,operation_id:'status_operation_0003'},options);
 const full={...c.input,operation_id:'status_operation_0004'};
 const busy=await projectExecution('openclaw_project_execute',full,options);
 assert.equal(busy.reason,'project_execution_queue_full');assert.equal(busy.currentExecution.operationId,c.input.operation_id);assert.equal(busy.currentExecution.state,'occupied');
 const r=await c.store.get(c.input.operation_id);await c.store.save({...r,state:'passed'});await c.store.release(r.operationId,r.digest);
 const old=await projectExecution('openclaw_project_result',{operation_id:full.operation_id},options);
 assert.equal(old.reason,'project_execution_queue_full');assert.equal(old.cached,true);assert.equal(old.currentExecution.state,'queued');assert.equal(old.currentExecution.queue.available,1);
});
test('retained terminal timeout is review-required; malformed lease is never idle',async t=>{
 const {store,input}=await fixture(t);const {record}=await store.begin(input,'d'.repeat(64));
 await store.save({...record,state:'inconclusive',reason:'command_outcome_requires_review',steps:[{name:'check',timedOut:true,processGroupAbsent:true}]});
 const r=await currentExecutionStatus(store);assert.equal(r.state,'review_required');assert.equal(r.recoveryTool,'openclaw_project_reconcile');assert.equal(r.modelInferenceRequired,false);
 await writeFile(join(store.dir,'active.lock'),'invalid',{mode:0o600});assert.equal((await currentExecutionStatus(store)).state,'unverified');
});

test('exited running runner becomes review-required without mutating or releasing original claim',async t=>{
 const {binding,store,input}=await fixture(t);const {record}=await store.begin(input,'d'.repeat(64));
 await store.save({...record,state:'running',runnerPid:99999999,steps:[{name:'check',state:'running'}]});
 const status=await currentExecutionStatus(store);
 assert.equal(status.state,'review_required');assert.equal(status.reason,'project_runner_exited');assert.equal(status.runnerState,'exited');
 assert.equal(status.recoveryTool,'openclaw_project_reconcile');
 assert.equal((await store.get(input.operation_id)).state,'running');assert.equal(await store.owns(record.operationId,record.digest),true);
 const result=await projectExecution('openclaw_project_result',{operation_id:input.operation_id},{binding,store});
 assert.equal(result.currentExecution.reason,'project_runner_exited');assert.equal(result.doNotRepeat,true);
 await store.save({...await store.get(input.operation_id),runnerPid:process.pid});
 assert.equal((await currentExecutionStatus(store)).state,'occupied');
});
