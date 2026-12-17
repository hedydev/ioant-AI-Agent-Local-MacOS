import {stageCandidate} from './candidate-check.mjs'
// One registered Git fast-forward + Python test run. No arbitrary shell and no AI.
import {assertNonoverlappingUpdate,verifyPreservation,preservationSnapshot} from './repository-preservation.mjs';
import {lstat,realpath,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {executionCommand,executionEnvironment,GIT_ARGS,redactExecutionOutput} from './project-execution-command.mjs';
import {SHA,executionPolicy} from './project-execution-policy.mjs';
import {validateTreeListing} from '../../stage2/project-self-update.mjs';
import {loadRepositoryTask,executeRepositoryTask,verifyTaskScript} from './repository-task.mjs';
import {collectRepositoryArtifacts} from './repository-artifacts.mjs';
import {deleteRemoteBranch} from './repository-delete-branch.mjs';
import {GIT_FETCH_TIMEOUT_MS,inspectFetchInterruption} from './git-fetch-recovery.mjs';
import {inspectExecutionRepository,createIsolatedRepository} from './execution-repository.mjs';
import {ALICE_RESTART_TASK,PRIOR_DENIED_RESTART,aliceLifecycleApproval,verifyAliceLifecyclePlan,verifyAliceLifecycleScript,validateAliceLifecycleReceipt} from './alice-lifecycle-policy.mjs';
export {inspectExecutionRepository} from './execution-repository.mjs';

const CANDIDATE_TREE_METADATA_LIMIT=1024*1024;

export function pythonTestEvidence(text,exitCode){
 const m=[...String(text).matchAll(/Ran (\d+) tests? in [^\r\n]+/g)].at(-1);
 const count=m?Number(m[1]):0;
 const skipped=Number(String(text).match(/^OK \([^\r\n]*skipped=(\d+)[^\r\n]*\)/m)?.[1]??0);
 const ok=exitCode===0&&count>skipped&&/^OK(?: \([^\r\n]*\))?\s*$/m.test(text);
 return {passed:ok,tests:count,skipped,exitCode};
}
export async function runRegisteredExecution(binding,operationId,{store,policyLoad=executionPolicy,
 command=executionCommand,inspect=inspectExecutionRepository,lifecycleApproval=aliceLifecycleApproval}={}){
 let record=await store.get(operationId),log='',retainLock=false;
 if(!record||record.state!=='accepted'||!await store.owns(operationId,record.digest))return;
 const save=async()=>store.save(record);
 const append=async text=>{
  const clean=redactExecutionOutput(text);
  if(Buffer.byteLength(log+clean)>262144){record.logTruncated=true;return;}
  log+=clean;record.report=await store.writeLog(operationId,log);
 };
 const step=async(name,file,args,options={})=>{
  const row={name,state:'running',startedAt:new Date().toISOString(),
   capability:file==='/usr/bin/git'?'git':'script',runtime:file.split('/').at(-1),
   ...(Number.isFinite(options.timeout)?{timeoutMs:options.timeout}:{}),
   ...(options.script?{script:options.script}:{} )};record.steps.push(row);await save();
  await append(`\n[${row.startedAt}] [${name}] started\n`);
  let streamed=false;
  const r=await command(file,args,{cwd:policy.repo,...options,
   onSpawn:async({processId})=>{row.processId=processId;row.processGroupAbsent=false;await save();},
   ...(name==='validate_tree'?{limit:CANDIDATE_TREE_METADATA_LIMIT}:{onOutput:async text=>{streamed=true;await append(text);}})});
  row.state=r.ok?'passed':r.timedOut?'inconclusive':'failed';row.exitCode=r.exitCode;
  row.timedOut=r.timedOut===true;row.finishedAt=new Date().toISOString();
  if(Number.isSafeInteger(r.processId)&&r.processId>1){row.processId=r.processId;row.processGroupAbsent=r.processGroupAbsent===true;}
  if(typeof r.signal==='string')row.signal=r.signal;
  let treeError;
  if(name==='validate_tree'){
   if(r.ok){
    let inventory;
    try{
     if(r.truncated)throw Error('candidate_tree_too_large');
     inventory=validateTreeListing(r.stdout,{maxMetadataBytes:CANDIDATE_TREE_METADATA_LIMIT});
    }catch(e){
     treeError=e;row.state='failed';
    }
    await append(treeError?'Git tree rejected: '+treeError.message+'\n':
     `Git tree validated: ${inventory.files} files, ${inventory.bytes} content bytes, ${Buffer.byteLength(r.stdout)} metadata bytes.\n`);
   }
  }
  else if(r.truncated){record.logTruncated=true;await append('Output omitted because capture limit was exceeded.\n');}
  else if(!streamed)await append(r.stdout+'\n'+r.stderr+'\n');
  const durationMs=Date.parse(row.finishedAt)-Date.parse(row.startedAt);
  await append(`\n[${row.finishedAt}] [${name}] finished state=${row.state} duration_ms=${durationMs}\n`);
  await save();
  if(treeError)throw treeError;
  if(!r.ok){
   if(name==='fetch'&&r.timedOut&&!r.outputFailed){
    try{
     record.fetchInterruption=await inspectFetchInterruption(record,policy,{inspect,command});
     record.actualCommit=record.beforeCommit;record.sourceCheckoutUpdated=false;row.state='failed';
     record.resultScope='Git fetch timed out and its process ended before any checkout update. Remote refs may have changed; fetch/sync did not pass. No retry or scripts.';
    }catch(e){record.fetchInterruption={state:'unverified',reason:/^[a-z_]+$/.test(e.message)?e.message:'fetch_settlement_unavailable'};retainLock=true;throw Error('command_outcome_requires_review');}
    throw Error('git_fetch_timeout');
   }
   if(r.timedOut||r.outputFailed||name==='fast_forward'||name==='delete_remote_branch'){retainLock=true;throw Error('command_outcome_requires_review');}
   throw Error('execution_step_failed');
  }
  return r;
 };
 let policy;
 try{
  policy=await policyLoad(binding,{action:record.input.action});
  if(!policy||record.input.action!==policy.action)throw Error('project_action_not_enabled');
  record.state='running';record.phase='running';record.runnerPid=process.pid;record.startedAt=new Date().toISOString();await save();
  const fetchOnly=record.input.action==='repository_fetch',syncOnly=record.input.action==='repository_sync',deleteOnly=record.input.action==='repository_delete_branch';
  const readOptions={command:(file,args,options)=>command(file,args,{...options,env:{...executionEnvironment(),GIT_OPTIONAL_LOCKS:'0'}}),allowDirty:true,requireRegisteredBranch:false,requireIdle:!fetchOnly};
  const isolated=record.input.action==='repository_task'&&record.input.workspace_mode==='isolated';
  const current=record.input.action==='repository_task'&&record.input.workspace_mode==='current';
  const lifecycle=record.input.action==='repository_task'&&record.input.task_file===ALICE_RESTART_TASK;
  if(lifecycle&&(!current||operationId===PRIOR_DENIED_RESTART))throw Error('alice_lifecycle_request_not_approved');
  const before=await inspect(policy,fetchOnly||syncOnly||deleteOnly||current||isolated?readOptions:{command,requireIdle:true});record.beforeCommit=before.head;
  record.beforeBranch=before.branch??null;record.headState=before.headState;
  record.workspaceMode=current?'current':isolated?'isolated':'in_place';
  if(deleteOnly){
   record.branchDeletion=await deleteRemoteBranch(record.input,policy,before,{git:(name,args,options={})=>step(name,'/usr/bin/git',[...GIT_ARGS,...args],{timeout:30000,...options})});
   const after=await inspect(policy,readOptions);if(after.head!==before.head||after.branch!==before.branch){retainLock=true;throw Error('repository_changed_during_remote_delete');}
   record.actualCommit=after.head;record.worktreeClean=!after.dirty;record.sourceCheckoutUpdated=false;record.state='passed';return;
  }
  if(current){
   record.sourceWorktreeDirty=before.dirty;record.sourceCheckoutUpdated=false;
   if(before.head!==record.input.expected_commit)throw Error('current_commit_mismatch');
   record.actualCommit=before.head;await save();
   const plan=await loadRepositoryTask(policy,before.head,record.input.task_file,{command:readOptions.command});
   record.taskTitle=plan.title;record.totalSteps=plan.steps.length;await save();
   let approval;
   if(lifecycle){
    approval=await lifecycleApproval(binding);
    if(record.lifecycleApproval&&record.lifecycleApproval.approvalSha256!==approval.approvalSha256)throw Error('alice_lifecycle_approval_changed');
    verifyAliceLifecyclePlan(plan,approval);await verifyAliceLifecycleScript(policy,approval);
    record.lifecycleApproval={approvalSha256:approval.approvalSha256,reference:approval.authorization.reference,platformReviewRequired:true};await save();
   }
   const verify=async(p,task,item)=>{
    const fresh=await inspect(p,readOptions);
    if(fresh.head!==before.head||fresh.branch!==before.branch)throw Error('repository_changed_before_task');
    await verifyTaskScript(p,task,item,{command:readOptions.command});
    if(lifecycle){const active=await lifecycleApproval(binding);if(active.approvalSha256!==approval.approvalSha256)throw Error('alice_lifecycle_approval_changed');await verifyAliceLifecycleScript(p,active);if(item.args[0]==='--restart')retainLock=true;}
   };
   const outputDir=await store.outputDirectory(operationId);
   record.task=await executeRepositoryTask(plan,policy,{operationId,outputDir,step,verify});
   record.artifacts=await collectRepositoryArtifacts(plan,outputDir,store,operationId);
   const end=await inspect(policy,readOptions);
   if(end.head!==before.head||end.branch!==before.branch)throw Error('repository_changed_during_tests');
   record.afterBranch=end.branch??null;record.worktreeClean=!end.dirty;record.state='passed';
   if(lifecycle){
    const file=join(outputDir,'alice_17879_client_restart.json'),s=await lstat(file);
    if(!s.isFile()||s.isSymbolicLink()||s.size>8192||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('alice_lifecycle_receipt_unverified');
    record.lifecycle=validateAliceLifecycleReceipt(JSON.parse(await readFile(file,'utf8')),operationId);
    record.state=record.lifecycle.state==='completed'?'passed':record.lifecycle.state;
    if(record.state!=='passed')record.reason=record.lifecycle.failureReason;
    retainLock=record.state==='inconclusive';
   }
   record.resultScope=lifecycle?'Approved Alice client lifecycle with verified replacement heartbeat/game session when passed; not movement/gameplay acceptance. No BDS/world control.':'Current workspace task with pinned committed entry scripts; other files may contain local edits. No fetch, update, branch switch, HEAD attachment or clone; no independent deployment acceptance.';return;
  }
  const originalRepo=policy.repo;
  if(isolated){record.sourceWorktreeDirty=before.dirty===true;policy=await createIsolatedRepository(policy,before.origin??policy.origins[0],{store,operationId,step});record.checkoutPath=policy.repo;}
  await save();
  const git=(name,args)=>step(name,'/usr/bin/git',[...GIT_ARGS,...args]);
  if(fetchOnly){
   record.sourceWorktreeDirty=before.dirty===true;record.sourceCheckoutUpdated=false;await save();
   await step('fetch','/usr/bin/git',[...GIT_ARGS,'fetch','--no-tags','origin','refs/heads/'+policy.branch+':refs/remotes/origin/'+policy.branch],{timeout:GIT_FETCH_TIMEOUT_MS});
   record.fetchedCommit=(await git('fetched_commit',['rev-parse','--verify','FETCH_HEAD'])).stdout.trim();
   record.remoteTrackingCommit=(await git('remote_tracking_commit',['rev-parse','--verify','refs/remotes/origin/'+policy.branch])).stdout.trim();
   if(!SHA.test(record.fetchedCommit)||record.remoteTrackingCommit!==record.fetchedCommit)throw Error('fetched_refs_unverified');
   const end=await inspect(policy,readOptions);record.actualCommit=end.head;record.worktreeClean=!end.dirty;
   if(end.head!==before.head||end.branch!==before.branch)throw Error('source_head_changed_during_fetch');
   if(record.input.expected_commit&&record.fetchedCommit!==record.input.expected_commit)throw Error('remote_commit_mismatch');
   record.state='passed';record.resultScope='Enrolled branch fetched; remote refs verified. Local HEAD/worktree not updated; no tests, clone, merge or deployment.';return;
  }
  await step('fetch','/usr/bin/git',[...GIT_ARGS,'fetch',...(isolated?['--depth=1']:[]),'--no-tags','origin','refs/heads/'+policy.branch],{timeout:GIT_FETCH_TIMEOUT_MS});
  const fetched=(await git('fetched_commit',['rev-parse','--verify','FETCH_HEAD'])).stdout.trim();
  if(fetched!==record.input.expected_commit)throw Error('remote_commit_mismatch');
  await git('validate_tree',['ls-tree','-rlz','--full-tree',fetched]);
  if(syncOnly){
   const ancestor=await command('/usr/bin/git',[...GIT_ARGS,'merge-base','--is-ancestor',before.head,fetched],{cwd:policy.repo});
   if(!ancestor.ok)throw Error('fast_forward_required');
   const preserved=await assertNonoverlappingUpdate(policy,before.head,fetched,{command});
   const fresh=await inspect(policy,readOptions);if(fresh.head!==before.head||fresh.branch!==before.branch)throw Error('repository_changed_before_update');
   if((await preservationSnapshot(policy,{command})).digest!==preserved.digest)throw Error('local_changes_changed_before_sync');
   if(before.head!==fetched)await git('fast_forward',['-c','merge.autoStash=false','merge','--ff-only','--no-overwrite-ignore','--no-autostash','--no-edit',fetched]);
   const end=await inspect(policy,readOptions);record.actualCommit=end.head;
   if(end.head!==fetched||end.branch!==before.branch)throw Error('updated_commit_unverified');
   record.afterBranch=end.branch??null;
   record.preservedLocalChanges=await verifyPreservation(policy,preserved,{command});
   record.sourceCheckoutUpdated=before.head!==fetched;record.worktreeClean=!end.dirty;record.state='passed';
   record.resultScope='Exact Git fast-forward with verified preservation of local changes; no scripts, tests, clone or deployment.';return;
  }
  if(!isolated){const ancestor=await command('/usr/bin/git',[...GIT_ARGS,'merge-base','--is-ancestor',before.head,fetched],{cwd:policy.repo});if(!ancestor.ok)throw Error('fast_forward_required');}
  const plan=policy.action==='repository_task'?await loadRepositoryTask(policy,fetched,record.input.task_file,{command}):null;
  if(plan){record.taskTitle=plan.title;record.totalSteps=plan.steps.length;}
  if(isolated){
   await git('isolated_checkout',['checkout','--quiet','--detach',fetched]);policy={...policy,detachedCommit:fetched};
  }else{
   const fresh=await inspect(policy,{command});if(fresh.head!==before.head)throw Error('repository_changed_before_update');
   if(before.head!==fetched)await git('fast_forward',['merge','--ff-only','--no-edit',fetched]);
  }
  const updated=await inspect(policy,{command});
  if(updated.head!==fetched)throw Error('updated_commit_unverified');record.actualCommit=updated.head;
  if(record.input.candidate){
   if(!isolated||!plan)throw Error('invalid_candidate_scope')
   record.candidate=await stageCandidate({source:originalRepo,repo:policy.repo,plan,patch:record.input.candidate,git})
   record.testedTree=record.candidate.tree
  }else record.testedCommit=fetched;
  await save();
  if(plan){
   const outputDir=await store.outputDirectory(operationId);
   record.task=await executeRepositoryTask(plan,policy,{operationId,outputDir,step,
    verify:(p,task,item)=>verifyTaskScript(p,task,item,{command})});
   record.artifacts=await collectRepositoryArtifacts(plan,outputDir,store,operationId);
  }else{
  const testPath=join(policy.repo,policy.testDirectory),testFile=join(testPath,policy.targetedTest);
  for(const path of [policy.python,testPath,testFile]){
   const st=await lstat(path);if(st.isSymbolicLink()&&path!==policy.python||await realpath(path)!==path&&path!==policy.python)
    throw Error('test_path_unverified');
   if(path===testFile&&!st.isFile()||path===testPath&&!st.isDirectory())throw Error('test_path_unverified');
  }
  for(const [name,args] of [
   ['targeted_python_regression',['-m','unittest','discover','-s',policy.testDirectory,'-p',policy.targetedTest,'-v']],
   ['full_mac_python_regression',['-m','unittest','discover','-s',policy.testDirectory,'-v']]]){
   const r=await step(name,policy.python,args,{timeout:300000});
   const evidence=pythonTestEvidence(r.stdout+'\n'+r.stderr,r.exitCode);
   record.steps.at(-1).tests=evidence.tests;record.steps.at(-1).skipped=evidence.skipped;await save();
   if(!evidence.passed)throw Error('positive_test_evidence_required');
  }
  }
  const end=await inspect(policy,{command,allowDirty:isolated});
  if(end.head!==fetched)throw Error('repository_changed_during_tests');
  if(record.candidate){
   if((await git('verified_tree',['write-tree'])).stdout.trim()!==record.testedTree)throw Error('candidate_tree_changed')
   await git('verified_files',['diff','--no-ext-diff','--quiet','--'])
  }else if(isolated&&end.dirty){
   const tracked=await command('/usr/bin/git',[...GIT_ARGS,'diff','--no-ext-diff','--quiet','HEAD','--'],{cwd:policy.repo});
   if(!tracked.ok)throw Error('tracked_checkout_changed_during_tests');
  }
  record.actualCommit=end.head;record.worktreeClean=!end.dirty;record.state='passed';
  if(isolated){record.sourceCheckoutUpdated=false;record.generatedCheckoutFiles=end.dirty===true;}
  record.resultScope=record.candidate?'Approved task passed on isolated candidate tree. No push or deployment.':plan?'Pinned repository task steps exited successfully; no independent deployment or application-effect acceptance.':'Local pinned Git update and Mac Python regressions only; no deployment or gameplay acceptance.';
 }catch(e){
  record.state=retainLock?'inconclusive':record.actualCommit?'failed':'blocked';
  record.reason=/^[a-z_]+$/.test(e.message)?e.message:'project_execution_requires_review';
  if(e.preflight){record.preflight=e.preflight;await append('[preflight] '+JSON.stringify(e.preflight)+'\n');}
 }finally{
  record.finishedAt=new Date().toISOString();
  if(!record.report)record.report=await store.writeLog(operationId,log);
  await save();
  if(!retainLock)await store.release(operationId,record.digest);
 }
}
