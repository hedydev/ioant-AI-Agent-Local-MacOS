// Explicit local user cancellation only. No inferred cancellation, replay, broad
// pkill, business cleanup or automatic release of uncertain effects.
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {executionCommand,executionEnvironment} from './project-execution-command.mjs';
import {privateRead,privateWrite,privateDirectory} from '../../console/private-files.mjs';
import {reconcileRepositoryTask} from './repository-task-recovery.mjs';
import {ALICE_RESTART_TASK} from './alice-lifecycle-policy.mjs';
const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const phase=r=>hash([r.digest,r.state,r.runnerPid,r.steps.at(-1)?.name,r.steps.at(-1)?.processId,r.steps.at(-1)?.startedAt]);
const same=(a,b)=>a&&b&&a.pid===b.pid&&a.started===b.started&&a.command===b.command;
const gone=pid=>{try{process.kill(pid,0);return false;}catch(e){return e.code==='ESRCH';}};
export async function stopProcessEvidence(r,{command=executionCommand}={}){
 const out=await command('/bin/ps',['-axo','pid=,ppid=,pgid=,lstart=,comm='],{env:{...executionEnvironment(),LC_ALL:'C',TZ:'UTC'},timeout:5000,limit:1048576});
 if(!out.ok||out.truncated)throw Error('process_evidence_unavailable');
 const rows=out.stdout.trim().split('\n').map(line=>{
  const m=line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.{24})\s+(.+)$/);if(!m)throw Error('process_evidence_unavailable');
  return {pid:+m[1],ppid:+m[2],pgid:+m[3],started:m[4],command:m[5]};
 });
 const runner=rows.find(x=>x.pid===r.runnerPid),groupId=r.steps.at(-1)?.processId;
 const leader=rows.find(x=>x.pid===groupId),group=rows.filter(x=>x.pgid===groupId);
 return {runner,leader,group,groupId,runnerGone:!runner&&gone(r.runnerPid),groupGone:!group.length&&gone(-groupId)};
}
export async function verifiedLive(r,{probe=stopProcessEvidence,command=executionCommand,jobScript=fileURLToPath(new URL('../../scripts/direct-openclaw-project-job.mjs',import.meta.url))}={}){
 const evidence=await probe(r);
 if(!evidence.runner||!evidence.leader||evidence.leader.ppid!==r.runnerPid||evidence.leader.pgid!==evidence.groupId||evidence.groupId===process.pid||evidence.runner.pid===process.pid)throw Error('task_process_identity_unverified');
 const runnerAt=Date.parse(evidence.runner.started+' UTC'),stepAt=Date.parse(evidence.leader.started+' UTC');
 if(!Number.isFinite(runnerAt)||!Number.isFinite(stepAt)||Math.abs(runnerAt-Date.parse(r.startedAt))>30000||Math.abs(stepAt-Date.parse(r.steps.at(-1).startedAt))>10000)throw Error('task_process_identity_unverified');
 const args=await command('/bin/ps',['-p',String(r.runnerPid),'-o','command='],{timeout:3000,limit:8192});
 // Fixed spawned argv has no secrets. Never return argv to the caller/log.
 if(!args.ok||args.truncated||!args.stdout.trim().endsWith(jobScript+' '+r.project+' '+r.operationId))throw Error('task_runner_identity_unverified');
 return evidence;
}
export async function taskStop({mode,operationId,reviewDigest},{binding,store,now=Date.now,probe=stopProcessEvidence,verify=verifiedLive,
 signal=(pid,s)=>process.kill(pid,s),pause=ms=>new Promise(r=>setTimeout(r,ms)),reconcile=reconcileRepositoryTask}={}){
 let dir,admitted=false;
 try{
  if(!['inspect','stop'].includes(mode)||mode==='stop'&&!/^[a-f0-9]{64}$/.test(reviewDigest??''))throw Error('invalid_stop_request');
  const r=await store.get(operationId);if(!r)throw Error('task_not_found');
  dir=join(store.dir,'task-cancellation');await mkdir(dir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});await privateDirectory(dir);
  let old;try{old=JSON.parse(await privateRead(join(dir,operationId+'.json')));}catch(e){if(e.code!=='ENOENT')throw e;}
  if(old){if(old.originalDigest!==r.digest)throw Error('cancellation_audit_mismatch');return {...old,cached:true,canStop:false};}
  if(r.state!=='running'||r.input.action!=='repository_task'||r.input.workspace_mode!=='current'||r.input.task_file===ALICE_RESTART_TASK||r.lifecycleApproval||r.lifecycle||!Number.isSafeInteger(r.runnerPid)||!Number.isSafeInteger(r.steps.at(-1)?.processId)||r.steps.at(-1)?.state!=='running')throw Error('task_stop_requires_live_recorded_script');
  if(!await store.owns(operationId,r.digest))throw Error('execution_lock_changed');
  const evidence=await verify(r,{probe});
  if(mode==='inspect'){
   const review={operationId,originalDigest:r.digest,phase:phase(r),runner:evidence.runner,leader:evidence.leader,group:evidence.group,at:now()};review.reviewDigest=hash(review);await privateWrite(join(dir,operationId+'.review.json'),review);
   return {state:'confirmation_required',canStop:true,operationId,project:r.project,reviewDigest:review.reviewDigest,step:r.steps.at(-1).name,scope:'recorded_local_command_group_and_its_verified_runner',effectsVerified:false};
  }
  const review=JSON.parse(await privateRead(join(dir,operationId+'.review.json')));
  if(review.reviewDigest!==reviewDigest||review.originalDigest!==r.digest||review.phase!==phase(r)||now()-review.at<0||now()-review.at>60000||!same(review.runner,evidence.runner)||!same(review.leader,evidence.leader))throw Error('stop_review_changed_or_expired');
  // An exclusive, immutable admission prevents concurrent or uncertain replay.
  const audit={schemaVersion:1,state:'stopping',operationId,originalDigest:r.digest,requestedAt:new Date(now()).toISOString(),requestedBy:'local_user',effectsVerified:false,taskRepeated:false,lockReleased:false,runner:evidence.runner,leader:evidence.leader,group:evidence.group,originalReceiptSha256:hash(await store.readStored(operationId,operationId+'.json',65536))};
  await writeFile(join(dir,operationId+'.json'),JSON.stringify(audit)+'\n',{mode:0o600,flag:'wx'});
  admitted=true;
  await writeFile(join(dir,operationId+'.original.json'),await store.readStored(operationId,operationId+'.json',65536),{mode:0o600,flag:'wx'});
  try{await writeFile(join(dir,operationId+'.original.log'),await store.readStored(operationId,operationId+'.log',262144),{mode:0o600,flag:'wx'});}catch(e){if(e.code!=='ENOENT')throw e;}
  if(phase(await store.get(operationId))!==review.phase||!await store.owns(operationId,r.digest))throw Error('task_changed_before_stop');
  let fresh=await verify(r,{probe});if(!same(fresh.runner,review.runner)||!same(fresh.leader,review.leader))throw Error('task_process_identity_changed');
  const requestSignal=async(pid,value)=>{
   (audit.signalRequests??=[]).push({pid,signal:value,at:new Date(now()).toISOString()});
   await privateWrite(join(dir,operationId+'.json'),audit);signal(pid,value);
  };
  audit.termRequested=true;await requestSignal(-evidence.groupId,'SIGTERM');
  for(let i=0;i<15;i++){await pause(200);fresh=await probe(r);if(fresh.groupGone)break;}
  if(!fresh.groupGone){
   // A surviving original member anchors group identity even if its leader exited.
   if(!fresh.group.some(x=>evidence.group.some(y=>same(x,y))))throw Error('task_process_identity_changed');
   audit.forceRequested=true;await requestSignal(-evidence.groupId,'SIGKILL');
  }
  for(let i=0;i<10;i++){await pause(200);fresh=await probe(r);if(fresh.groupGone&&fresh.runnerGone)break;}
  if(!fresh.runnerGone){
   if(!same(fresh.runner,evidence.runner))throw Error('task_runner_identity_changed');
   await requestSignal(r.runnerPid,'SIGTERM');
   for(let i=0;i<10;i++){await pause(200);fresh=await probe(r);if(fresh.runnerGone)break;}
   if(!fresh.runnerGone){if(!same(fresh.runner,evidence.runner))throw Error('task_runner_identity_changed');audit.runnerForceRequested=true;await requestSignal(r.runnerPid,'SIGKILL');}
  }
  for(let i=0;i<10;i++){await pause(200);fresh=await probe(r);if(fresh.groupGone&&fresh.runnerGone)break;}
  audit.finalEvidence=fresh;
  if(!fresh.groupGone||!fresh.runnerGone)throw Error('task_stop_outcome_unverified');
  let owns=false;try{owns=await store.owns(operationId,r.digest);}catch(e){if(e.code!=='ENOENT')throw e;}
  if(owns){
   const preview=await reconcile({mode:'inspect',operation_id:operationId},{binding,store});
   if(preview.state==='review_ready')audit.reconciliation=await reconcile({mode:'resolve',operation_id:operationId,review_digest:preview.review_digest,acknowledge_effects_unverified:true},{binding,store});
   try{owns=await store.owns(operationId,r.digest);}catch(e){if(e.code==='ENOENT')owns=false;else throw e;}
  }
  audit.lockReleased=!owns;audit.state=owns?'stopped_review_required':'stopped';audit.finishedAt=new Date(now()).toISOString();
  await privateWrite(join(dir,operationId+'.json'),audit);return {...audit,canStop:false};
 }catch(e){
  const reason=/^[a-z_]+$/.test(e.message)?e.message:'task_stop_unavailable';
  if(dir&&mode==='stop'&&admitted){
   try{const path=join(dir,operationId+'.json'),a=JSON.parse(await privateRead(path));if(a.state==='stopping'){a.state='inconclusive';a.reason=reason;await privateWrite(path,a);}}catch{}
  }
  return {state:'blocked',canStop:false,reason,effectsVerified:false,taskRepeated:false};
 }
}
