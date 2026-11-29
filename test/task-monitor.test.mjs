import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,chmod,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTaskMonitor,logPhase} from '../console/task-monitor.mjs';
import {ProjectExecutionStore} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';

async function fixture(t){
 const parent=await realpath(await mkdtemp(join(tmpdir(),'task-monitor-')));await chmod(parent,0o700);t.after(()=>rm(parent,{recursive:true,force:true}));
 const binding={projectKey:'monitor-project',agentId:'monitor-project'},store=new ProjectExecutionStore(binding,{parent});
 const {record}=await store.begin({operation_id:'monitor_validation_0001',action:'repository_task',workspace_mode:'current',task_file:'.openclaw/tasks/validate.json'},'d'.repeat(64));
 await store.save({...record,state:'running',runnerPid:process.pid,startedAt:new Date().toISOString(),steps:[{name:'build',capability:'script',state:'running',script:'scripts/build.sh'}]});
 await store.writeLog(record.operationId,'Compiling Core.swift\npassword=private-never-forward\n');
 const monitor=createTaskMonitor({parent,bindings:()=>({[binding.projectKey]:binding}),grants:()=>({projects:{[binding.projectKey]:{repo:'/fixture/ioant-Clip'}}}),health:async()=>({state:'ready'})});
 return {parent,binding,store,record,monitor};
}
test('current leases produce a compact live task with log activity, without prompts or raw logs',async t=>{
 const c=await fixture(t),s=await c.monitor();
 assert.equal(s.tasks.length,1);assert.equal(s.tasks[0].status,'running');assert.equal(s.tasks[0].projectName,'Clip');assert.equal(s.tasks[0].phaseKey,'compiling');
 assert.ok(s.tasks[0].lastActivityAt);assert.equal(s.counts.running,1);assert.equal(s.readOnly,true);
 assert.equal(JSON.stringify(s).includes('private-never-forward'),false);
 assert.equal(await c.store.owns(c.record.operationId,c.record.digest),true);
});
test('dead runner is attention, not endless running; resolved historical running does not reappear',async t=>{
 const c=await fixture(t);
 await c.store.save({...await c.store.get(c.record.operationId),runnerPid:99999999});
 const s=await c.monitor();assert.equal(s.tasks[0].status,'attention');assert.equal(s.tasks[0].reason,'project_runner_exited');assert.equal(s.counts.running,0);
 await c.store.release(c.record.operationId,c.record.digest);
 const cold=createTaskMonitor({parent:c.parent,bindings:()=>({[c.binding.projectKey]:c.binding}),grants:()=>({projects:{}}),health:async()=>({state:'ready'})});
 assert.deepEqual((await cold()).tasks,[]);assert.equal((await c.store.get(c.record.operationId)).state,'running');
});
test('observed completion remains visible briefly, without scanning or changing history',async t=>{
 const c=await fixture(t);await c.monitor();
 await c.store.save({...await c.store.get(c.record.operationId),state:'passed',finishedAt:new Date().toISOString()});await c.store.release(c.record.operationId,c.record.digest);
 const s=await c.monitor();assert.equal(s.tasks[0].status,'completed');assert.equal(s.counts.running,0);assert.equal((await c.store.get(c.record.operationId)).state,'passed');
});
test('transport failure and unreadable receipt stay distinct from confirmed idle',async t=>{
 const c=await fixture(t);await writeFile(c.store.path(c.record.operationId),'{}',{mode:0o600});
 const s=await c.monitor();assert.equal(s.tasks[0].status,'attention');assert.deepEqual(s.warnings,['receipt']);
});
test('semantic log phases never transmit arbitrary source, credential or log text',()=>{
 assert.equal(logPhase('error: secret source payload'),'errors');
 assert.equal(logPhase('private data without known progress markers'),'executing');
 assert.equal(logPhase('BEGIN BUILD macOS'),'building');
 assert.equal(logPhase('Ran 6 tests in 0.1s'),'testing');
});
