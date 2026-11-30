import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,realpath,chmod,rm,writeFile} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {ProjectExecutionStore} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';
import {RepositoryQueue} from '../integrations/chatgpt-openclaw/repository-queue.mjs';
import {runQueuedExecution} from '../integrations/chatgpt-openclaw/repository-queue-runner.mjs';
import {createTaskMonitor} from '../console/task-monitor.mjs';
async function fixture(t){
 const parent=await realpath(await mkdtemp(join(tmpdir(),'repository-queue-')));await chmod(parent,0o700);t.after(()=>rm(parent,{recursive:true,force:true}));
 const binding={projectKey:'queue-fixture',agentId:'queue-fixture'},store=new ProjectExecutionStore(binding,{parent});
 const begin=i=>store.begin({operation_id:'queued_operation_'+String(i).padStart(4,'0'),action:'repository_task',workspace_mode:'current',expected_commit:'a'.repeat(40),task_file:'.openclaw/tasks/check.json'},String(i).padStart(64,'0'));
 return {parent,binding,store,begin,queue:new RepositoryQueue(store)};
}
test('three admitted operations, a fourth rejected, unique claims and private tokens',async t=>{
 const c=await fixture(t),claims=await Promise.all([1,2,3,4].map(c.begin));
 assert.equal(claims.filter(c=>c.created).length,3);assert.equal(claims.filter(c=>c.record.reason==='project_execution_queue_full').length,1);
 const q=await c.queue.snapshot();assert.equal(q.admitted,3);assert.equal(q.available,0);assert.equal(q.jobs.filter(j=>j.active).length,1);
 assert.deepEqual(q.jobs.filter(j=>!j.active).map(j=>j.position),[1,2]);assert.equal(JSON.stringify(q).includes('token'),false);
 assert.equal((await c.begin(1)).created,false);
});
test('waiting workers run FIFO with at most one owner, and duplicates never replay',async t=>{
 const c=await fixture(t);await c.begin(1);await c.begin(2);await c.begin(3);
 let running=0,maxRunning=0;const order=[];
 const run=async(_b,id,{store})=>{
  assert.equal(await store.owns(id,(await store.get(id)).digest),true);running++;maxRunning=Math.max(maxRunning,running);order.push(id);
  const r=await store.get(id);await store.save({...r,state:'running',runnerPid:process.pid,startedAt:new Date().toISOString()});
  await new Promise(r=>setTimeout(r,20));await store.save({...await store.get(id),state:'passed',finishedAt:new Date().toISOString()});running--;await store.release(id,r.digest);
 };
 await Promise.all([3,2,2,1].map(i=>runQueuedExecution(c.binding,'queued_operation_'+String(i).padStart(4,'0'),{store:c.store,run,sleep:()=>new Promise(r=>setTimeout(r,5))})));
 assert.deepEqual(order,['queued_operation_0001','queued_operation_0002','queued_operation_0003']);assert.equal(maxRunning,1);
 await runQueuedExecution(c.binding,'queued_operation_0002',{store:c.store,run});assert.equal(order.length,3);assert.equal((await c.queue.snapshot()).admitted,0);
});
test('an existing legacy active task consumes one of three places',async t=>{
 const c=await fixture(t);await c.store.admit();
 await writeFile(join(c.store.dir,'active.lock'),JSON.stringify({operationId:'legacy_operation_0001',digest:'f'.repeat(64)}),{mode:0o600});
 assert.equal((await c.begin(1)).created,true);assert.equal((await c.begin(2)).created,true);assert.equal((await c.begin(3)).record.reason,'project_execution_queue_full');
 assert.equal((await c.queue.snapshot()).admitted,3);
});
test('queue expiry never releases the active owner or executes source',async t=>{
 const c=await fixture(t);const owner=await c.begin(1);await c.begin(2);let ran=0;
 await runQueuedExecution(c.binding,'queued_operation_0002',{store:c.store,now:()=>Date.now()+7200000,run:async()=>ran++});
 assert.equal(ran,0);assert.equal((await c.store.get('queued_operation_0002')).reason,'project_queue_wait_timeout');assert.equal(await c.store.owns(owner.record.operationId,owner.record.digest),true);assert.equal((await c.queue.snapshot()).admitted,1);
});
test('dead unstarted queue worker settles without replay; running uncertain work stays locked',async t=>{
 const c=await fixture(t),first=await c.begin(1);await c.begin(2);
 const r=await c.store.get('queued_operation_0002');await c.store.save({...r,phase:'queued',queueRunnerPid:99999999});
 await writeFile(join(c.queue.dir,r.operationId+'.runner.json'),JSON.stringify({operationId:r.operationId,digest:r.digest,pid:99999999}),{mode:0o600});
 await c.queue.settleExitedWaiters();assert.equal((await c.store.get(r.operationId)).reason,'project_queue_runner_exited');assert.equal(await c.store.owns(first.record.operationId,first.record.digest),true);
 await c.store.save({...await c.store.get(first.record.operationId),state:'running',runnerPid:99999998,startedAt:new Date().toISOString()});
 await c.queue.settleExitedWaiters();assert.equal(await c.store.owns(first.record.operationId,first.record.digest),true);
});
test('native monitor displays the two waiting jobs and their positions',async t=>{
 const c=await fixture(t);await c.begin(1);await c.begin(2);await c.begin(3);
 const owner=await c.store.get('queued_operation_0001');await c.store.save({...owner,state:'running',phase:'running',runnerPid:process.pid,startedAt:new Date().toISOString()});
 const monitor=createTaskMonitor({parent:c.parent,bindings:()=>({[c.binding.projectKey]:c.binding}),grants:()=>({projects:{}}),health:async()=>({state:'ready'})});
 const snapshot=await monitor();assert.equal(snapshot.counts.running,1);assert.equal(snapshot.counts.queued,2);
 assert.deepEqual(snapshot.tasks.filter(t=>t.status==='queued').map(t=>t.queuePosition),[1,2]);assert.ok(snapshot.tasks.filter(t=>t.status==='queued').every(t=>t.canStop===false));
});

test('failed queued launch drops only its reservation and preserves the active task',async t=>{
 const {projectExecution}=await import('../integrations/chatgpt-openclaw/project-execution.mjs');
 const c=await fixture(t),first=await c.begin(1);
 const r=await projectExecution('openclaw_project_execute',{operation_id:'queued_launch_failure_0001',conversation_key:'queue_launch_fixture_0001',action:'repository_task',workspace_mode:'current',expected_commit:'a'.repeat(40),task_file:'.openclaw/tasks/check.json'},{binding:c.binding,store:c.store,policy:async()=>({action:'repository_task'}),launch:async()=>{throw Error('spawn failed');}});
 assert.equal(r.reason,'project_runner_not_started');assert.equal(await c.store.owns(first.record.operationId,first.record.digest),true);assert.equal((await c.queue.snapshot()).admitted,1);
});

test('expired first-owner admission is not executed simply because its lease is free to use',async t=>{
 const c=await fixture(t);await c.begin(1);let ran=0;
 await runQueuedExecution(c.binding,'queued_operation_0001',{store:c.store,now:()=>Date.now()+7200000,run:async()=>ran++});
 assert.equal(ran,0);assert.equal((await c.store.get('queued_operation_0001')).reason,'project_queue_wait_timeout');assert.equal((await c.queue.snapshot()).admitted,0);assert.equal(await c.queue.active(),null);
});
test('a settled non-owner reservation cannot permanently block later queue entries',async t=>{
 const c=await fixture(t);await c.begin(1);const second=await c.begin(2);
 await c.store.save({...second.record,state:'blocked',reason:'project_runner_not_started',finishedAt:new Date().toISOString()});
 await c.queue.settleExitedWaiters();assert.equal((await c.queue.snapshot()).admitted,1);assert.equal(await c.store.owns('queued_operation_0001','1'.padStart(64,'0')),true);
});

test('a crashed worker that claimed before its first progress write can be settled without executing source',async t=>{
 const c=await fixture(t);await c.begin(1);await c.begin(2);const r=await c.store.get('queued_operation_0002');
 await writeFile(join(c.queue.dir,r.operationId+'.runner.json'),JSON.stringify({operationId:r.operationId,digest:r.digest,pid:99999999}),{mode:0o600});
 assert.equal((await c.queue.snapshot()).jobs.find(j=>j.operationId===r.operationId).state,'review_required');
 await c.queue.settleExitedWaiters();assert.equal((await c.store.get(r.operationId)).reason,'project_queue_runner_exited');assert.equal((await c.queue.snapshot()).admitted,1);
});
