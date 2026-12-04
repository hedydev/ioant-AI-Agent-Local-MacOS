import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,chmod,rm,writeFile,mkdir} from 'node:fs/promises';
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
 const monitor=createTaskMonitor({ollama:async()=>({state:'ready',residentBytes:0,modelNames:[]}),parent,bindings:()=>({[binding.projectKey]:binding}),grants:()=>({projects:{[binding.projectKey]:{repo:'/fixture/ioant-Clip'}}}),health:async()=>({state:'ready'})});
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
 const cold=createTaskMonitor({ollama:async()=>({state:'ready',residentBytes:0,modelNames:[]}),parent:c.parent,bindings:()=>({[c.binding.projectKey]:c.binding}),grants:()=>({projects:{}}),health:async()=>({state:'ready'})});
 assert.deepEqual((await cold()).tasks,[]);assert.equal((await c.store.get(c.record.operationId)).state,'running');
});
test('observed completion remains visible briefly, without scanning or changing history',async t=>{
 const c=await fixture(t);
 const running=await c.store.get(c.record.operationId);running.totalSteps=1;running.steps[0].processId=99999992;await c.store.save(running);
 const live=await c.monitor();assert.equal(live.tasks[0].canStop,true);assert.equal(live.tasks[0].completedSteps,0);
 const final=await c.store.get(c.record.operationId);final.state='passed';final.finishedAt=new Date().toISOString();final.steps[0].state='passed';final.steps[0].finishedAt=final.finishedAt;
 await c.store.save(final);await c.store.release(c.record.operationId,c.record.digest);
 const s=await c.monitor();assert.equal(s.tasks[0].status,'completed');assert.equal(s.tasks[0].canStop,false);
 assert.equal(s.tasks[0].completedSteps,1);assert.equal(s.tasks[0].totalSteps,1);assert.equal(s.counts.running,0);assert.equal((await c.store.get(c.record.operationId)).state,'passed');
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

test('failed completion refreshes partial steps and disables stopping without inventing success',async t=>{
 const c=await fixture(t);await c.monitor();
 const r=await c.store.get(c.record.operationId);r.state='failed';r.totalSteps=2;r.steps=[{name:'first',state:'passed'},{name:'second',state:'failed'}];await c.store.save(r);await c.store.release(c.record.operationId,c.record.digest);
 const task=(await c.monitor()).tasks[0];assert.equal(task.status,'failed');assert.equal(task.completedSteps,1);assert.equal(task.totalSteps,2);assert.equal(task.canStop,false);
});
test('completion retention starts at first observed completion and expires at two minutes',async t=>{
 const c=await fixture(t);let clock=Date.now();
 const monitor=createTaskMonitor({ollama:async()=>({state:'ready',residentBytes:0,modelNames:[]}),parent:c.parent,bindings:()=>({[c.binding.projectKey]:c.binding}),grants:()=>({projects:{}}),health:async()=>({state:'ready'}),now:()=>clock});
 await monitor();clock+=10000;
 const r=await c.store.get(c.record.operationId);r.state='passed';await c.store.save(r);await c.store.release(c.record.operationId,c.record.digest);
 assert.equal((await monitor()).tasks.length,1);clock+=119999;assert.equal((await monitor()).tasks.length,1);clock+=1;assert.equal((await monitor()).tasks.length,0);
});

test('finished Agent timeout displays its recorded cause rather than expected runner exit',async t=>{
 const c=await fixture(t),id='agent_timeout_ui_0001',inference=join(c.parent,'mcp-local-inference'),computer=join(c.parent,'direct-computer-'+c.binding.projectKey);
 await mkdir(inference,{mode:0o700});await mkdir(computer,{mode:0o700});
 const reservation={project:c.binding.projectKey,operationId:id,at:new Date().toISOString(),slot:0};
 for(const name of ['slot-0.json','active.json'])await writeFile(join(inference,name),JSON.stringify(reservation),{mode:0o600});
 await writeFile(join(computer,id+'.json'),JSON.stringify({operationId:id,state:'finished',phase:'agent_running',runnerPid:99999999,startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),result:{state:'inconclusive',reason:'agent_cli_timeout'}}),{mode:0o600});
 const row=(await c.monitor()).tasks.find(r=>r.kind==='computer');assert.equal(row.status,'attention');assert.equal(row.reason,'agent_cli_timeout');assert.equal(row.canStop,false);
});
test('recover button is limited to held interrupted fixed scripts and disappears after release',async t=>{
 const c=await fixture(t),r=await c.store.get(c.record.operationId);
 Object.assign(r,{state:'inconclusive',reason:'command_outcome_requires_review'});r.steps[0].timedOut=true;r.steps[0].state='inconclusive';await c.store.save(r);
 const attention=(await c.monitor()).tasks[0];assert.equal(attention.status,'attention');assert.equal(attention.canRecover,true);assert.equal(attention.canStop,false);
 await c.store.release(r.operationId,r.digest);const ended=(await c.monitor()).tasks[0];assert.equal(ended.canRecover,false);
});
test('Git and native Agent review cards cannot use fixed-script recovery',async t=>{
 const c=await fixture(t),r=await c.store.get(c.record.operationId);r.state='inconclusive';r.reason='command_outcome_requires_review';r.input.action='repository_sync';r.steps[0].timedOut=true;await c.store.save(r);
 assert.equal((await c.monitor()).tasks[0].canRecover,false);
});
test('resolved inconclusive receipt displays recovered outcome rather than another actionable blocker',async t=>{
 const {createHash}=await import('node:crypto');const {readFile}=await import('node:fs/promises');
 const c=await fixture(t),r=await c.store.get(c.record.operationId);r.state='inconclusive';r.reason='command_outcome_requires_review';r.steps[0].timedOut=true;r.steps[0].state='inconclusive';await c.store.save(r);await c.monitor();
 const dir=join(c.store.dir,'task-reconciliation');await mkdir(dir,{mode:0o700});
 const audit={operationId:r.operationId,originalDigest:r.digest,originalReceiptSha256:createHash('sha256').update(await readFile(c.store.path(r.operationId))).digest('hex'),decision:'reviewed_local_task_ended_effects_unverified',state:'resolved',lockReleased:true,effectsVerified:false,taskRepeated:false,originalReceiptPreserved:true,reconciledAt:new Date().toISOString()};
 await writeFile(join(dir,r.operationId+'.json'),JSON.stringify(audit),{mode:0o600});await c.store.release(r.operationId,r.digest);
 const final=(await c.monitor()).tasks[0];assert.equal(final.status,'reviewed');assert.equal(final.canRecover,false);assert.equal(final.canStop,false);
});
