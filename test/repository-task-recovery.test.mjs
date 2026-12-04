import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,chmod,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {ProjectExecutionStore} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';
import {reconcileRepositoryTask,repositoryTaskRecoveryReceipt,probeRepositoryTask} from '../integrations/chatgpt-openclaw/repository-task-recovery.mjs';
import {parseRepositoryTask} from '../integrations/chatgpt-openclaw/repository-task.mjs';
import {executionCommand} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
import {reconcileProjectExecution} from '../integrations/chatgpt-openclaw/project-recovery.mjs';
import {ALICE_RESTART_TASK} from '../integrations/chatgpt-openclaw/alice-lifecycle-policy.mjs';
const id='build_timeout_test_0001';
test('MCP generic recovery retains effect acknowledgment and immutable source checks',async t=>{
 const c=await fixture(t),raw=await readFile(c.store.path(id),'utf8');
 const review=await reconcileProjectExecution({mode:'inspect',operation_id:id},c.options);
 assert.equal(review.state,'review_ready');
 assert.equal(review.resolveAcknowledgment,'effects_unverified_no_replay');
 assert.equal((await reconcileProjectExecution({mode:'resolve',operation_id:id,review_digest:review.review_digest,acknowledge_effects_unverified:false},c.options)).state,'blocked');
 assert.equal(await c.store.owns(id,c.record.digest),true);
 const done=await reconcileProjectExecution({mode:'resolve',operation_id:id,review_digest:review.review_digest},c.options);
 assert.equal(done.acknowledgment,'reviewed_digest_contract');
 assert.equal(done.lockReleased,true);assert.equal(done.effectsVerified,false);assert.equal(await readFile(c.store.path(id),'utf8'),raw);
});
test('MCP recovery exposes process blockers, rejects caller garbage and preserves Alice dispatch',async t=>{
 const c=await fixture(t);c.evidence.scopedProcessIds=[123];
 const blocked=await reconcileProjectExecution({mode:'inspect',operation_id:id},c.options);
 assert.equal(blocked.reason,'task_processes_not_quiescent');assert.deepEqual(blocked.processEvidence.scopedProcessIds,[123]);
 assert.equal((await reconcileProjectExecution({mode:'inspect',operation_id:id,reviewed_cwd_pids:[123,123]},c.options)).state,'blocked');
 assert.equal((await reconcileProjectExecution({mode:'inspect',operation_id:id,command:'anything'},c.options)).state,'blocked');
 let called=false;const options={...c.options,store:{get:async()=>({input:{task_file:ALICE_RESTART_TASK}})},lifecycle:async()=>{called=true;return {state:'alice_checked'};}};
 assert.equal((await reconcileProjectExecution({mode:'inspect',operation_id:id},options)).state,'alice_checked');assert.equal(called,true);
 called=false;assert.equal((await reconcileProjectExecution({mode:'resolve',operation_id:id,acknowledge_effects_unverified:true},options)).state,'blocked');assert.equal(called,false);
});
async function fixture(t){
 const parent=await realpath(await mkdtemp(join(tmpdir(),'task-recovery-')));await chmod(parent,0o700);t.after(()=>rm(parent,{recursive:true,force:true}));
 const repo=join(parent,'repo');await mkdir(repo);await mkdir(join(repo,'scripts'));await mkdir(join(repo,'.openclaw/tasks'),{recursive:true});
 const git=(...args)=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null',...args],{cwd:repo}).toString().trim();
 git('init','-q','--initial-branch=main');git('remote','add','origin','https://example.com/user/repo.git');
 await writeFile(join(repo,'scripts/build.sh'),'#!/bin/bash\nexit 0\n');
 const task={schemaVersion:1,title:'Build',steps:[{name:'build',runtime:'bash',script:'scripts/build.sh',timeoutSeconds:420}]};
 await writeFile(join(repo,'.openclaw/tasks/build.json'),JSON.stringify(task));git('add','scripts/build.sh','.openclaw/tasks/build.json');git('-c','user.name=Fixture','-c','user.email=fixture@example.com','commit','-qm','fixture');
 const head=git('rev-parse','HEAD'),binding={projectKey:'test-project',agentId:'test-agent'},store=new ProjectExecutionStore(binding,{parent});
 const {record}=await store.begin({operation_id:id,action:'repository_task',workspace_mode:'current',expected_commit:head,task_file:'.openclaw/tasks/build.json'},'d'.repeat(64));
 Object.assign(record,{state:'inconclusive',reason:'command_outcome_requires_review',actualCommit:head,beforeBranch:'main',runnerPid:99999999,
  steps:[{name:'build',capability:'script',timedOut:true,state:'inconclusive'}]});await store.save(record);
 const policy={repo,branch:'main',origins:['https://example.com/user/repo.git'],scriptRoots:['scripts'],runtimes:{bash:'/bin/bash'}};
 const evidence={runnerExited:true,recordedProcessGroupsAbsent:true,scopedProcessIds:[],compilerProcessIds:[],legacyProcessEvidence:true};
 const options={store,binding,policyLoad:async()=>policy,probe:async()=>({...evidence})};
 return {store,record,policy,evidence,options};
}
test('reviewed timeout release preserves original receipt and same-ID claim, never releases a new task',async t=>{
 const c=await fixture(t),raw=await readFile(c.store.path(id),'utf8');
 const r=await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options);assert.equal(r.state,'review_ready');assert.equal(await c.store.owns(id,c.record.digest),true);
 const done=await reconcileRepositoryTask({mode:'resolve',operation_id:id,review_digest:r.review_digest,acknowledge_effects_unverified:true},c.options);
 assert.equal(done.state,'resolved');assert.equal(done.effectsVerified,false);assert.equal(await readFile(c.store.path(id),'utf8'),raw);
 assert.equal((await c.store.begin(c.record.input,c.record.digest)).created,false);
 const next=await c.store.begin({...c.record.input,operation_id:'new_build_test_0002'},'e'.repeat(64));assert.equal(next.created,true);
 const cached=await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options);assert.equal(cached.cached,true);
 assert.equal(await c.store.owns('new_build_test_0002','e'.repeat(64)),true);
 assert.equal((await repositoryTaskRecoveryReceipt(c.store,id)).lockReleased,true);
});
test('running process, changed evidence, expired review, missing acknowledgment and lifecycle are blocked',async t=>{
 const c=await fixture(t);
 c.evidence.scopedProcessIds=[123];assert.equal((await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options)).reason,'task_processes_not_quiescent');c.evidence.scopedProcessIds=[];
 const r=await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options);assert.equal(r.state,'review_ready');
 const args={mode:'resolve',operation_id:id,review_digest:r.review_digest,acknowledge_effects_unverified:true};
 assert.equal((await reconcileRepositoryTask({...args,acknowledge_effects_unverified:false},c.options)).reason,'invalid_task_recovery_input');
 assert.equal((await reconcileRepositoryTask(args,{...c.options,now:()=>Date.now()+61000})).reason,'task_review_changed_or_expired');
 c.evidence.legacyProcessEvidence=false;assert.equal((await reconcileRepositoryTask(args,c.options)).reason,'task_review_changed_or_expired');
 assert.equal(await c.store.owns(id,c.record.digest),true);
 // Existing lifecycle records cannot enter the generic recovery path.
 const other=await fixture(t);const raw=JSON.parse(await readFile(other.store.path(id),'utf8'));raw.lifecycleApproval={approvalSha256:'a'.repeat(64)};await writeFile(other.store.path(id),JSON.stringify(raw),{mode:0o600});
 assert.equal((await reconcileRepositoryTask({mode:'inspect',operation_id:id},other.options)).reason,'task_recovery_not_applicable');
});
test('pinned entry script changes block recovery and malformed sidecars do not hide original result',async t=>{
 const c=await fixture(t);await writeFile(join(c.policy.repo,'scripts/build.sh'),'changed');
 assert.equal((await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options)).reason,'task_script_revision_changed');
 await mkdir(join(c.store.dir,'task-reconciliation'),{recursive:true,mode:0o700});await writeFile(join(c.store.dir,'task-reconciliation',id+'.json'),'{}',{mode:0o600});
 assert.equal((await repositoryTaskRecoveryReceipt(c.store,id)).state,'unverified');assert.equal((await c.store.get(id)).state,'inconclusive');
});
test('process probe refuses active runner and detects scoped process without collecting argv',async()=>{
 await assert.rejects(probeRepositoryTask({runnerPid:process.pid,steps:[]},{repo:'/fixture'}),/original_runner_still_present/);
 const calls=[];const command=async(file,args)=>{calls.push(args);return {ok:true,truncated:false,stdout:file==='/bin/ps'?'87654 1 87654 /usr/bin/cargo\n':'p87654\nn/fixture\n'};};
 const r=await probeRepositoryTask({runnerPid:99999999,steps:[]},{repo:'/fixture'},{command});
 assert.deepEqual(r.scopedProcessIds,[87654]);assert.deepEqual(r.compilerProcessIds,[87654]);assert.equal(calls.flat().some(a=>/args|command=|environment/.test(a)),false);
});
test('explicit cwd review only accepts recorded group exit and verified pre-existing processes',async()=>{
 const record={runnerPid:99999999,createdAt:'2026-11-06T22:30:15.834Z',
  steps:[{processId:99999998,processGroupAbsent:true}]};
 const policy={repo:'/fixture'};
 const reviewedCwdPids=[87654];
 let start='Fri Nov  6 21:30:15 2026',parent=1;
 const command=async(file,args)=>({ok:true,truncated:false,stdout:
  file.endsWith('lsof')?'p87654\nn/fixture\np87655\nn/fixture\n':
  args[0]==='-p'?`87654 ${parent} 87654 ${start}\n`:'87654 1 87654 /bin/zsh\n87655 1 87655 /usr/bin/cargo\n'});
 const r=await probeRepositoryTask(record,policy,{command,reviewedCwdPids});
 assert.deepEqual(r.scopedProcessIds,[87655]);
 assert.deepEqual(r.compilerProcessIds,[87655]);
 assert.deepEqual(r.reviewedCwdProcesses,[{pid:87654,ppid:1,pgid:87654,name:'zsh',startedAt:'2026-11-06T21:30:15.000Z'}]);
 start='Fri Nov  6 22:30:15 2026';
 await assert.rejects(probeRepositoryTask(record,policy,{command,reviewedCwdPids}),/reviewed_cwd_process_unverified/);
 start='Fri Nov  6 21:30:15 2026';parent=2;
 await assert.rejects(probeRepositoryTask(record,policy,{command,reviewedCwdPids}),/reviewed_cwd_process_unverified/);
 await assert.rejects(probeRepositoryTask({...record,steps:[{}]},policy,{command,reviewedCwdPids}),/reviewed_cwd_requires_recorded_group_exit/);
});
test('changing the reviewed cwd evidence invalidates a pending release',async t=>{
 const c=await fixture(t);
 const options={...c.options,probe:async(_record,_policy,{reviewedCwdPids})=>({...c.evidence,reviewedCwdProcesses:reviewedCwdPids})};
 const r=await reconcileRepositoryTask({mode:'inspect',operation_id:id},{...options,reviewedCwdPids:[123]});
 assert.equal(r.state,'review_ready');
 const args={mode:'resolve',operation_id:id,review_digest:r.review_digest,acknowledge_effects_unverified:true};
 assert.equal((await reconcileRepositoryTask(args,options)).reason,'task_review_changed_or_expired');
 assert.equal(await c.store.owns(id,c.record.digest),true);
 assert.equal((await reconcileRepositoryTask(args,{...options,reviewedCwdPids:[123]})).state,'resolved');
});
test('explicit hour-long task budget is allowed and command timeout records exited process evidence',async()=>{
 const task={schemaVersion:1,title:'Long local build',steps:[{name:'build',runtime:'bash',script:'scripts/build.sh',timeoutSeconds:3600}]};
 assert.equal(parseRepositoryTask(JSON.stringify(task)).steps[0].timeoutSeconds,3600);task.steps[0].timeoutSeconds=3601;assert.throws(()=>parseRepositoryTask(JSON.stringify(task)),/invalid_task_step/);
 const r=await executionCommand('/bin/sleep',['10'],{timeout:30});assert.equal(r.timedOut,true);assert.equal(r.signal,'SIGTERM');assert.equal(r.processGroupAbsent,true);assert.ok(r.processId>1);
});

test('orphan running recovery binds log and runner-group evidence, preserves receipt and log',async t=>{
 const c=await fixture(t);
 const raw={...c.record,state:'running',reason:undefined,steps:[{name:'build',capability:'script',state:'running'}]};
 await writeFile(c.store.path(id),JSON.stringify(raw)+'\n',{mode:0o600});
 await c.store.writeLog(id,'partial build output\n');
 Object.assign(c.evidence,{runnerProcessGroupAbsent:true,runnerChildProcessIds:[]});
 const receipt=await readFile(c.store.path(id),'utf8'),log=await readFile(c.store.path(id,'log'),'utf8');
 const review=await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options);
 assert.equal(review.state,'review_ready',JSON.stringify(review));
 assert.equal(review.evidence.recoveryKind,'orphan_running_runner');
 assert.equal(review.evidence.originalLog.bytes,Buffer.byteLength(log));
 const args={mode:'resolve',operation_id:id,review_digest:review.review_digest,acknowledge_effects_unverified:true};
 c.evidence.runnerProcessGroupAbsent=false;
 assert.equal((await reconcileRepositoryTask(args,c.options)).reason,'task_processes_not_quiescent');
 c.evidence.runnerProcessGroupAbsent=true;c.evidence.runnerChildProcessIds=[123];
 assert.equal((await reconcileRepositoryTask(args,c.options)).reason,'task_processes_not_quiescent');
 c.evidence.runnerChildProcessIds=[];
 await c.store.writeLog(id,'changed log');
 assert.equal((await reconcileRepositoryTask(args,c.options)).reason,'task_review_changed_or_expired');
 await c.store.writeLog(id,log);
 const done=await reconcileRepositoryTask(args,c.options);
 assert.equal(done.state,'resolved');assert.equal(done.effectsVerified,false);assert.equal(done.taskRepeated,false);
 assert.equal(await readFile(c.store.path(id),'utf8'),receipt);assert.equal(await readFile(c.store.path(id,'log'),'utf8'),log);
 const next=await c.store.begin({...c.record.input,operation_id:'new_after_orphan_0001'},'e'.repeat(64));assert.equal(next.created,true);
 assert.equal((await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options)).cached,true);
 assert.equal(await c.store.owns(next.record.operationId,next.record.digest),true);
});
test('orphan running recovery rejects Git, lifecycle, incomplete evidence and changed source',async t=>{
 for(const patch of [{input:{action:'repository_sync'}},{lifecycle:{}},{runnerPid:process.pid}]){
  const c=await fixture(t),r={...c.record,state:'running',steps:[{name:'build',capability:'script',state:'running'}],...patch};
  await writeFile(c.store.path(id),JSON.stringify(r),{mode:0o600});await c.store.writeLog(id,'partial');
  const out=await reconcileRepositoryTask({mode:'inspect',operation_id:id},{...c.options,probe:probeRepositoryTask});
  assert.equal(out.state,'blocked');assert.equal(await c.store.owns(id,c.record.digest),true);
 }
});
test('process probe detects Apple compiler, runner children and runner process group survivors',async()=>{
 const record={runnerPid:99999999,steps:[{processId:99999998}]};
 const command=async file=>({ok:true,truncated:false,stdout:file.endsWith('lsof')?'p87654\nn/elsewhere\n':
  '87654 99999999 99999999 /usr/bin/swift-frontend\n'});
 const out=await probeRepositoryTask(record,{repo:'/fixture'},{command});
 assert.deepEqual(out.compilerProcessIds,[87654]);assert.deepEqual(out.runnerChildProcessIds,[87654]);
 assert.equal(out.legacyProcessEvidence,false);
});

test('old review digests do not acquire implicit acknowledgment; fresh MCP inspect is required',async t=>{
 const c=await fixture(t);
 const old=await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options);
 assert.equal(old.resolveAcknowledgment,undefined);
 const blocked=await reconcileProjectExecution({mode:'resolve',operation_id:id,review_digest:old.review_digest},c.options);
 assert.equal(blocked.reason,'task_recovery_acknowledgment_required');assert.equal(await c.store.owns(id,c.record.digest),true);
 const fresh=await reconcileProjectExecution({mode:'inspect',operation_id:id},c.options);
 const result=await reconcileProjectExecution({mode:'resolve',operation_id:id,review_digest:fresh.review_digest},c.options);
 assert.equal(result.state,'resolved');assert.equal(result.effectsVerified,false);assert.equal(result.taskRepeated,false);
});
test('digest-only MCP resolution still rejects expiry and changed process evidence',async t=>{
 const c=await fixture(t),review=await reconcileProjectExecution({mode:'inspect',operation_id:id},c.options);
 const args={mode:'resolve',operation_id:id,review_digest:review.review_digest};
 assert.equal((await reconcileProjectExecution(args,{...c.options,now:()=>Date.now()+61000})).reason,'task_review_changed_or_expired');
 c.evidence.legacyProcessEvidence=false;
 assert.equal((await reconcileProjectExecution(args,c.options)).reason,'task_review_changed_or_expired');
 assert.equal(await c.store.owns(id,c.record.digest),true);
});
test('acknowledgment contract cannot be added to an old review without invalidating its digest',async t=>{
 const c=await fixture(t),old=await reconcileRepositoryTask({mode:'inspect',operation_id:id},c.options);
 const path=join(c.store.dir,'task-reconciliation',id+'.review.json');
 const review=JSON.parse(await readFile(path,'utf8'));review.resolveAcknowledgment='effects_unverified_no_replay';
 await writeFile(path,JSON.stringify(review),{mode:0o600});
 const result=await reconcileProjectExecution({mode:'resolve',operation_id:id,review_digest:old.review_digest},c.options);
 assert.equal(result.reason,'task_review_changed_or_expired');assert.equal(await c.store.owns(id,c.record.digest),true);
});
