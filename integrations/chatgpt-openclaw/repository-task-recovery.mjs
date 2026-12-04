// Local maintainer review only. Never retries work or changes its original outcome.
import {inspectAppleCwdService} from './repository-task-apple-service.mjs';
import {basename} from 'node:path';
import {createHash} from 'node:crypto';
import {executionCommand,executionEnvironment} from './project-execution-command.mjs';
import {executionPolicy} from './project-execution-policy.mjs';
import {inspectExecutionRepository} from './execution-repository.mjs';
import {loadRepositoryTask,verifyTaskScript} from './repository-task.mjs';
import {ALICE_RESTART_TASK} from './alice-lifecycle-policy.mjs';
import {reviewExecutionRecovery,readExecutionRecovery} from './execution-recovery.mjs';
const absent=pid=>{try{process.kill(pid,0);return false;}catch(e){return e.code==='ESRCH';}};

export async function probeRepositoryTask(record,policy,{command=executionCommand,reviewedCwdPids=[],appleService=inspectAppleCwdService}={}){
 if(!Number.isSafeInteger(record.runnerPid)||record.runnerPid<2||!absent(record.runnerPid))throw Error('original_runner_still_present');
 // No argv/environment collection. cwd evidence and conservative global compiler
 // detection also cover legacy receipts without a recorded command process group.
 const ps=await command('/bin/ps',['-axo','pid=,ppid=,pgid=,comm='],{timeout:10000,limit:1048576});
 const files=await command('/usr/sbin/lsof',['-a','-u',String(process.getuid()),'-d','cwd','-Fpn'],{timeout:15000,limit:1048576});
 if(!ps.ok||ps.truncated||!files.ok||files.truncated)throw Error('process_evidence_unavailable');
 const rows=ps.stdout.trim().split('\n').map(line=>line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/)).map(m=>{
  if(!m)throw Error('process_evidence_unverified');return {pid:Number(m[1]),ppid:Number(m[2]),pgid:Number(m[3]),name:basename(m[4]),executable:m[4]};
 });
 const excluded=new Set([process.pid]);let parent=process.pid;
 while(parent){const row=rows.find(r=>r.pid===parent);parent=row?.ppid;if(parent)excluded.add(parent);}
 let pid=null;const scoped=new Set();
 for(const line of files.stdout.split('\n')){
  if(/^p\d+$/.test(line))pid=Number(line.slice(1));
  if(line.startsWith('n')&&(line.slice(1)===policy.repo||line.slice(1).startsWith(policy.repo+'/'))&&pid&&!excluded.has(pid))scoped.add(pid);
 }
 const compilers=rows.filter(r=>!excluded.has(r.pid)&&/^(cargo(?:-.*)?|rustc|rust-lld|rust-objcopy|clang(?:\+\+)?|ld|codesign|hdiutil|xcodebuild|XCBBuildService|swift(?:c|-frontend|-build|-test|-driver)?|ninja|make|cmake)$/.test(r.name));
 const groups=record.steps.map(s=>s.processId).filter(p=>Number.isSafeInteger(p)&&p>1);
 const groupAbsent=groups.every(p=>absent(-p)&&!rows.some(r=>r.pgid===p));
 const runnerProcessGroupAbsent=absent(-record.runnerPid)&&!rows.some(r=>r.pgid===record.runnerPid);
 const runnerChildProcessIds=rows.filter(r=>r.ppid===record.runnerPid).map(r=>r.pid).sort((a,b)=>a-b);
 const ignoredAppleServices=[];
 // Modern receipts prove every command group and runner group/child ended.
 // Legacy or live work never gains a cwd-service exception.
 const recordedGroupsExited=groups.length>0&&groups.length===record.steps.length&&groupAbsent&&runnerProcessGroupAbsent&&runnerChildProcessIds.length===0;
 if(recordedGroupsExited)for(const row of rows.filter(r=>scoped.has(r.pid)&&r.name==='DTServiceHub')){
  const verified=await appleService(row,{rows,record,repo:policy.repo,recordedGroupsExited,command});
  if(verified){scoped.delete(row.pid);ignoredAppleServices.push(verified);}
 }
 const reviewedCwdProcesses=[];
 if(reviewedCwdPids.length){
  const taskCreatedAt=Date.parse(record.createdAt);
  if(!Number.isFinite(taskCreatedAt)||!groupAbsent||groups.length!==record.steps.length||record.steps.at(-1)?.processGroupAbsent!==true)throw Error('reviewed_cwd_requires_recorded_group_exit');
  const starts=await command('/bin/ps',['-p',reviewedCwdPids.join(','),'-o','pid=,ppid=,pgid=,lstart='],
   {env:{...executionEnvironment(),LC_ALL:'C',TZ:'UTC'},timeout:10000,limit:16384});
  if(!starts.ok||starts.truncated)throw Error('reviewed_cwd_process_unverified');
  const startRows=starts.stdout.trim().split('\n').map(line=>line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/));
  for(const pid of reviewedCwdPids){
   const row=rows.find(r=>r.pid===pid);
   const start=startRows.find(m=>m&&Number(m[1])===pid);
   const startedAt=start?Date.parse(start[4]+' UTC'):NaN;
   // ps reports whole seconds. Require its entire time bucket to precede the task.
   if(!scoped.has(pid)||!row||!start||row.ppid!==Number(start[2])||row.pgid!==Number(start[3])||
    groups.includes(row.pgid)||!Number.isFinite(startedAt)||startedAt+1000>taskCreatedAt)throw Error('reviewed_cwd_process_unverified');
   reviewedCwdProcesses.push({pid,ppid:row.ppid,pgid:row.pgid,name:row.name,startedAt:new Date(startedAt).toISOString()});
   scoped.delete(pid);
  }
 }
 return {runnerExited:true,scopedProcessIds:[...scoped].sort((a,b)=>a-b),compilerProcessIds:compilers.map(r=>r.pid).sort((a,b)=>a-b),
  ...(scoped.size?{scopedProcessDetails:rows.filter(r=>scoped.has(r.pid)).map(({pid,ppid,pgid,name})=>({pid,ppid,pgid,name}))}:{}),
  recordedProcessGroupsAbsent:groupAbsent,runnerProcessGroupAbsent,runnerChildProcessIds,
  legacyProcessEvidence:groups.length<record.steps.length,...(ignoredAppleServices.length?{ignoredAppleServices}:{}),...(reviewedCwdProcesses.length?{reviewedCwdProcesses}:{})};
}

export const repositoryTaskRecoveryApplicable=r=>r&&(r.state==='running'||r.state==='inconclusive'&&r.reason==='command_outcome_requires_review')&&r.input.action==='repository_task'&&
  r.input.workspace_mode==='current'&&r.input.task_file!==ALICE_RESTART_TASK&&!r.lifecycleApproval&&!r.lifecycle&&
  r.steps.length>0&&r.steps.at(-1).capability==='script'&&
  (r.state==='running'?r.steps.at(-1).state==='running':r.steps.at(-1).timedOut===true)&&r.steps.slice(0,-1).every(s=>s.state==='passed');
const recovery={directory:'task-reconciliation',decision:'reviewed_local_task_ended_effects_unverified'};
export async function reconcileRepositoryTask(args,{binding,store,policyLoad=executionPolicy,probe=probeRepositoryTask,now=Date.now,reviewedCwdPids=[],digestAcknowledgment=false}={}){
 if(reviewedCwdPids.length>64||new Set(reviewedCwdPids).size!==reviewedCwdPids.length||reviewedCwdPids.some(pid=>!Number.isSafeInteger(pid)||pid<2))throw Error('invalid_reviewed_cwd_pids');
 reviewedCwdPids=[...reviewedCwdPids].sort((a,b)=>a-b);
 const applicable=repositoryTaskRecoveryApplicable;
 const snapshot=async r=>{
  const p=await policyLoad(binding,{action:'repository_task'});if(!p)throw Error('task_recovery_policy_unavailable');
  const repo=await inspectExecutionRepository(p,{allowDirty:true,requireRegisteredBranch:false,requireIdle:true});
  if(repo.head!==r.actualCommit||repo.head!==r.input.expected_commit||repo.branch!==r.beforeBranch)throw Error('repository_changed_since_task');
  const plan=await loadRepositoryTask(p,repo.head,r.input.task_file);
  for(const item of plan.steps)await verifyTaskScript(p,plan,item);
  const evidence=await probe(r,p,{reviewedCwdPids});
  if(evidence.runnerExited!==true||evidence.recordedProcessGroupsAbsent!==true||
   r.state==='running'&&(evidence.runnerProcessGroupAbsent!==true||!Array.isArray(evidence.runnerChildProcessIds)||evidence.runnerChildProcessIds.length)||
   !Array.isArray(evidence.scopedProcessIds)||!Array.isArray(evidence.compilerProcessIds)||evidence.scopedProcessIds.length||evidence.compilerProcessIds.length)throw Object.assign(Error('task_processes_not_quiescent'),{processEvidence:evidence});
  let originalLog;
  try{
   const text=await store.readStored(r.operationId,r.operationId+'.log',262144);
   originalLog={bytes:Buffer.byteLength(text),sha256:createHash('sha256').update(text).digest('hex')};
  }catch(e){if(e.code!=='ENOENT'||r.state==='running')throw e;}
  return {repo:{head:repo.head,branch:repo.branch,dirty:repo.dirty},definitionSha256:plan.definitionSha256,evidence,
   ...(originalLog?{originalLog}:{}),...(r.state==='running'?{recoveryKind:'orphan_running_runner',runnerPid:r.runnerPid}:{})};
 };
 return reviewExecutionRecovery(args,{store,applicable,snapshot,now,digestAcknowledgment,...recovery});
}
export const repositoryTaskRecoveryReceipt=(store,id)=>readExecutionRecovery(store,id,recovery);
