// Read the current lease, not a historical busy receipt. Never acquires/releases it.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {privateExecutionPath,finalExecution} from './project-execution-store.mjs';
import {operationId} from './computer-task-store.mjs';
import {RepositoryQueue} from './repository-queue.mjs';
export async function currentExecutionStatus(store){
 let queue;try{queue=await new RepositoryQueue(store).snapshot();}catch{return {state:'unverified',reason:'execution_queue_unverified',modelInferenceRequired:false};}
 try{
  const path=join(store.dir,'active.lock');await privateExecutionPath(path);
  const text=await readFile(path,'utf8');if(text.length>1024)throw Error('invalid_lease');
  const lease=JSON.parse(text);if(!operationId.test(lease.operationId??'')||!/^[a-f0-9]{64}$/.test(lease.digest??''))throw Error('invalid_lease');
  const r=await store.get(lease.operationId);if(!r||r.digest!==lease.digest)throw Error('lease_receipt_mismatch');
  // Avoid claiming the old owner remains current across a completed release.
  if(await readFile(path,'utf8')!==text)throw Error('lease_changed');
  let runnerExited=false;
  if(r.state==='running'&&Number.isSafeInteger(r.runnerPid)&&r.runnerPid>1){
   try{process.kill(r.runnerPid,0);}catch(e){if(e.code==='ESRCH')runnerExited=true;else throw e;}
  }
  const queuedWorkerExited=queue.jobs.some(j=>j.operationId===r.operationId&&j.runnerExited);
  const retained=finalExecution(r.state)||runnerExited||queuedWorkerExited,step=r.steps.at(-1),recoverableTask=r.input.action==='repository_task';
  return {state:retained?'review_required':'occupied',queue,operationId:r.operationId,
   receiptState:r.state,action:r.input.action,reason:queuedWorkerExited?'project_queue_runner_exited':runnerExited?'project_runner_exited':r.reason??null,
   ...(r.state==='running'?{runnerPid:r.runnerPid??null,runnerState:runnerExited?'exited':'unverified_live'}:{}),
   ...(r.input.task_file?{taskFile:r.input.task_file}:{}),
   ...(step?{lastStep:{name:step.name,timedOut:step.timedOut===true,processGroupAbsent:step.processGroupAbsent===true}}:{}),
   modelInferenceRequired:false,doNotSubmitNewWork:retained||queue.available===0,
   nextAction:retained?(recoverableTask?'Read the original receipt/log and review its effects; use project_reconcile inspect. Do not retry, delete locks or queue a model diagnostic.':'Read the original receipt/log and use its action-specific local maintenance; generic repository task recovery excludes Git. Do not retry or delete locks.'):'Poll this operation ID. Up to two additional authorized tasks may wait for this project checkout; never replay an existing operation.',
   ...(retained&&recoverableTask?{recoveryTool:'openclaw_project_reconcile'}:{})};
 }catch(e){return e.code==='ENOENT'?{state:queue.jobs.length?'queued':'idle',queue,modelInferenceRequired:false}:{state:'unverified',reason:'execution_lease_unverified',modelInferenceRequired:false};}
}
