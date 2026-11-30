// Three admitted fixed jobs per project, one existing checkout/active lease.
// Reservations never authorize replay or stale-lock takeover.
import {join} from 'node:path';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {privateDirectory,privateRead} from '../../console/private-files.mjs';
import {operationId} from './computer-task-store.mjs';
export const REPOSITORY_QUEUE_CAPACITY=3;
export const REPOSITORY_QUEUE_WAIT_MS=3600000;
const absent=pid=>{try{process.kill(pid,0);return false;}catch(e){return e.code==='ESRCH';}};
export class RepositoryQueue {
 constructor(store){this.store=store;this.dir=join(store.dir,'queue');}
 async admit(){await mkdir(this.dir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});await privateDirectory(this.dir);}
 async jobs(){
  const rows=[];
  try{await privateDirectory(this.dir);}catch(e){if(e.code==='ENOENT')return rows;throw e;}
  for(let slot=0;slot<REPOSITORY_QUEUE_CAPACITY;slot++){
   let row;try{row=JSON.parse(await privateRead(join(this.dir,'slot-'+slot+'.json')));}catch(e){if(e.code==='ENOENT')continue;throw e;}
   if(row.slot!==slot||!operationId.test(row.operationId??'')||!/^[a-f0-9]{64}$/.test(row.digest??'')||typeof row.token!=='string'||!Number.isFinite(Date.parse(row.at))||!/^\d+$/.test(row.order??''))throw Error('project_queue_unverified');
   rows.push(row);
  }
  return rows.sort((a,b)=>a.at.localeCompare(b.at)||a.order.localeCompare(b.order)||a.slot-b.slot);
 }
 async active(){
  try{return JSON.parse(await privateRead(join(this.store.dir,'active.lock')));}catch(e){if(e.code==='ENOENT')return null;throw e;}
 }
 async reserve(record){
  await this.admit();
  const jobs=await this.jobs(),active=await this.active();
  const legacy=active&&!jobs.some(j=>j.operationId===active.operationId&&j.digest===active.digest);
  for(let slot=legacy?1:0;slot<REPOSITORY_QUEUE_CAPACITY;slot++){
   const row={slot,operationId:record.operationId,digest:record.digest,token:randomUUID(),at:record.createdAt,order:process.hrtime.bigint().toString().padStart(24,'0')};
   try{await writeFile(join(this.dir,'slot-'+slot+'.json'),JSON.stringify(row)+'\n',{mode:0o600,flag:'wx'});return row;}
   catch(e){if(e.code!=='EEXIST')throw e;}
  }
  return null;
 }
 async acquire(record){
  const jobs=await this.jobs(),own=jobs.find(j=>j.operationId===record.operationId&&j.digest===record.digest&&j.token===record.queue?.token);
  if(!own)throw Error('project_queue_reservation_changed');
  const active=await this.active();
  if(active)return active.operationId===record.operationId&&active.digest===record.digest;
  if(jobs[0]?.token!==own.token)return false;
  try{await writeFile(join(this.store.dir,'active.lock'),JSON.stringify({operationId:record.operationId,digest:record.digest}),{mode:0o600,flag:'wx'});return true;}
  catch(e){if(e.code==='EEXIST')return false;throw e;}
 }
 async drop(record){
  if(!record.queue)return;
  const row=(await this.jobs()).find(j=>j.slot===record.queue.slot);
  // The reservation may already have been released and reused. Never delete it.
  if(!row||row.operationId!==record.operationId||row.digest!==record.digest||row.token!==record.queue.token)return;
  await unlink(join(this.dir,'slot-'+row.slot+'.json')).catch(e=>{if(e.code!=='ENOENT')throw e;});
 }
 async claimRunner(record){
  await this.admit();
  const path=join(this.dir,record.operationId+'.runner.json');
  try{await writeFile(path,JSON.stringify({operationId:record.operationId,digest:record.digest,pid:process.pid})+'\n',{mode:0o600,flag:'wx'});return true;}
  catch(e){if(e.code==='EEXIST')return false;throw e;}
 }
 async settleExitedWaiters(){
  for(const job of await this.jobs()){
   const r=await this.store.get(job.operationId);
   if(!r||r.digest!==job.digest||r.queue?.token!==job.token)throw Error('project_queue_receipt_mismatch');
   if(['passed','failed','blocked'].includes(r.state)){
    const active=await this.active();
    if(active?.operationId!==r.operationId||active.digest!==r.digest)await this.drop(r);
    continue;
   }
   if(r.state!=='accepted'||r.phase!=='queued'||r.startedAt||r.steps.length)continue;
   let claim;try{claim=JSON.parse(await privateRead(join(this.dir,r.operationId+'.runner.json')));}catch(e){if(e.code==='ENOENT')continue;throw e;}
   if(claim.operationId!==r.operationId||claim.digest!==r.digest||!Number.isSafeInteger(claim.pid)||claim.pid<2||r.queueRunnerPid!==undefined&&claim.pid!==r.queueRunnerPid||!absent(claim.pid))continue;
   // The runner always persists running before repository inspection/execution.
   // A dead, still-queued worker with zero steps provably never ran the source.
   const fresh=await this.store.get(r.operationId);
   if(fresh.state!=='accepted'||fresh.phase!=='queued'||fresh.startedAt||fresh.steps.length||fresh.queueRunnerPid!==undefined&&fresh.queueRunnerPid!==claim.pid)continue;
   try{await this.store.save({...fresh,state:'blocked',reason:'project_queue_runner_exited',finishedAt:new Date().toISOString(),queueSettlement:{runnerExited:true,sourceExecutionInvoked:false,runnerPid:claim.pid}});}
   catch(e){if(e.message==='execution_state_conflict'&&(await this.store.get(r.operationId)).state==='blocked')continue;throw e;}
   const active=await this.active();
   if(active?.operationId===r.operationId&&active.digest===r.digest){
    try{await this.store.release(r.operationId,r.digest);}catch(e){const current=await this.active();if(current?.operationId===r.operationId&&current.digest===r.digest)throw e;}
   }
   else await this.drop(r);
  }
 }
 async snapshot(){
  const jobs=await this.jobs(),active=await this.active();let position=0;
  const rows=[];
  for(const j of jobs){
   const isActive=active?.operationId===j.operationId&&active.digest===j.digest;
   const r=await this.store.get(j.operationId);if(!r||r.digest!==j.digest)throw Error('project_queue_receipt_mismatch');
   let runnerPid=r.queueRunnerPid;
   if(r.phase==='queued'&&runnerPid===undefined){
    try{const claim=JSON.parse(await privateRead(join(this.dir,r.operationId+'.runner.json')));if(claim.operationId!==r.operationId||claim.digest!==r.digest||!Number.isSafeInteger(claim.pid)||claim.pid<2)throw Error('project_queue_runner_unverified');runnerPid=claim.pid;}catch(e){if(e.code!=='ENOENT')throw e;}
   }
   const dead=r.phase==='queued'&&Number.isSafeInteger(runnerPid)&&absent(runnerPid);
   rows.push({operationId:j.operationId,active:isActive,position:isActive?0:++position,runnerExited:dead,state:dead?'review_required':isActive?'active':'queued'});
  }
  const legacy=active&&!jobs.some(j=>j.operationId===active.operationId&&j.digest===active.digest);
  return {capacity:REPOSITORY_QUEUE_CAPACITY,maxRunning:1,maxWaiting:2,waitTimeoutSeconds:REPOSITORY_QUEUE_WAIT_MS/1000,admitted:jobs.length+(legacy?1:0),available:Math.max(0,REPOSITORY_QUEUE_CAPACITY-jobs.length-(legacy?1:0)),jobs:rows};
 }
}
