// Compact read-only status projection: inspect current leases, never scan history,
// invoke models, start work, recover tasks, or expose task prompts/log contents.
import {taskMonitorOllama} from './task-monitor-ollama.mjs';
import {join} from 'node:path';
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {registeredProjectBindings} from '../integrations/chatgpt-openclaw/project-binding.mjs';
import {readRepositoryTaskGrants} from '../integrations/chatgpt-openclaw/repository-task-policy.mjs';
import {ProjectExecutionStore} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';
import {currentExecutionStatus} from '../integrations/chatgpt-openclaw/execution-status.mjs';
import {repositoryTaskRecoveryReceipt,repositoryTaskRecoveryApplicable} from '../integrations/chatgpt-openclaw/repository-task-recovery.mjs';
import {ALICE_RESTART_TASK} from '../integrations/chatgpt-openclaw/alice-lifecycle-policy.mjs';
import {privateRead,privateDirectory} from './private-files.mjs';
import {readScheduler} from './scheduler.mjs';
import {discoverHealth} from './health.mjs';
import {PRIVATE_ROOT,HEALTH_FILE,LEGACY_HEALTH_FILE} from './config.mjs';

const valid=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(x);
const ended=new Set(['passed','failed','blocked','inconclusive','returned']);
export function logPhase(text){
 // Only emit fixed semantic keys; never forward arbitrary log lines or source.
 for(const line of text.split('\n').reverse()){
  if(/\b(error:|BUILD FAILED|FAIL:|FAILED \()/i.test(line))return 'errors';
  if(/\b(BUILD SUCCEEDED|tests? passed|OK|passed)\b/i.test(line))return 'checks';
  if(/\b(Compiling|swiftc|swift-frontend|CompileSwift|Rustc)\b/i.test(line))return 'compiling';
  if(/\b(BEGIN BUILD|Building|xcodebuild)\b/i.test(line))return 'building';
  if(/\b(Ran \d+ tests?|Test Suite|Testing|test session|snapshot)\b/i.test(line))return 'testing';
  if(/\b(fetch|Receiving objects|Resolving deltas)\b/i.test(line))return 'fetching';
 }
 return 'executing';
}
async function logActivity(store,id){
 await privateDirectory(store.dir);let file;
 try{
  file=await open(store.path(id,'log'),constants.O_RDONLY|constants.O_NOFOLLOW);
  const s=await file.stat();
  if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>262144)throw Error('unsafe_log');
  const size=Math.min(s.size,8192),buffer=Buffer.alloc(size);
  await file.read(buffer,0,size,Math.max(0,s.size-size));
  return {lastActivityAt:new Date(s.mtimeMs).toISOString(),logBytes:s.size,phaseKey:logPhase(buffer.toString('utf8'))};
 }catch(e){if(e.code==='ENOENT')return {lastActivityAt:null,logBytes:0,phaseKey:'executing'};throw e;}
 finally{await file?.close();}
}
function titleKey(r,kind){
 if(kind==='computer')return 'computer';
 if(r.input?.action==='repository_sync')return 'sync';
 if(r.input?.action==='repository_fetch')return 'fetch';
 if(/validat|regression|test/.test(r.input?.task_file??r.input?.action??''))return 'validate';
 if(/build|package/.test(r.input?.task_file??''))return 'build';
 return 'task';
}
function baseRow(r,project,kind,name){
 const s=r.steps?.at(-1);
 return {id:kind+':'+project+':'+r.operationId,operationId:r.operationId,project,projectName:name,kind,
  titleKey:titleKey(r,kind),title:typeof r.taskTitle==='string'?r.taskTitle.slice(0,200):null,
  startedAt:r.agentStartedAt??r.startedAt??r.createdAt??null,finishedAt:r.finishedAt??null,
  step:s?.name??null,stepStartedAt:s?.startedAt??null,budgetSeconds:Number.isFinite(s?.timeoutMs)?s.timeoutMs/1000:null,
  script:s?.script??null,completedSteps:r.steps?.filter(x=>x.state==='passed').length??0,
  totalSteps:Number.isInteger(r.totalSteps)?r.totalSteps:null,lastActivityAt:r.updatedAt??r.agentStartedAt??r.startedAt??null};
}
export function createTaskMonitor({parent=PRIVATE_ROOT,bindings=registeredProjectBindings,grants=readRepositoryTaskGrants,
 scheduler=readScheduler,ollama=taskMonitorOllama,health=()=>discoverHealth([HEALTH_FILE,LEGACY_HEALTH_FILE]),now=Date.now}={}){
 const watched=new Map();let polling=null;
 const sample=async()=>{
  const bs=bindings(),gs=grants().projects;
  const names=Object.fromEntries(Object.values(bs).map(b=>[b.projectKey,(gs[b.projectKey]?.repo?.split('/').at(-1)??b.projectKey).replace(/^ioant[-_]/i,'').replace(/[-_]MacOS$/i,' · macOS')]));
  const [queue,transport,engine]=await Promise.all([scheduler(parent,bs,{residency:async()=>null}),health(),
   Promise.resolve().then(ollama).catch(()=>({state:'unavailable',residentBytes:null,modelNames:[]}))]);
  const active=new Map(),warnings=[];
  for(const lease of queue.repositories){
   if(!['held','queued'].includes(lease.state)||!valid(lease.operationId)||!bs[lease.project]){warnings.push('receipt');continue;}
   active.set('execution:'+lease.project+':'+lease.operationId,{project:lease.project,id:lease.operationId,kind:'execution',queued:lease.state==='queued',queuePosition:lease.queuePosition,runnerExited:lease.runnerExited});
  }
  if(queue.native.state!=='observed')warnings.push('queue');
  for(const lease of [...queue.native.reservations,...(queue.native.active?[queue.native.active]:[])]){
   if(valid(lease.operationId)&&bs[lease.project])active.set('computer:'+lease.project+':'+lease.operationId,{project:lease.project,id:lease.operationId,kind:'computer'});
   else warnings.push('receipt');
  }
  const rows=[];
  for(const [key,ref] of active){
   try{
    const b=bs[ref.project];let r,status,extra={};
    if(ref.kind==='execution'){
     const store=new ProjectExecutionStore(b,{parent});r=await store.get(ref.id);if(!r)throw Error('receipt_missing');
     const current=ref.queued?{state:ref.runnerExited?'review_required':'queued',operationId:ref.id,reason:ref.runnerExited?'project_queue_runner_exited':null}:await currentExecutionStatus(store);
     // A completed release may race the scheduler's earlier lease snapshot.
     if(current.state==='idle')continue;
     if(current.operationId!==ref.id)throw Error('lease_changed');
     status=current.state==='review_required'?'attention':current.state==='queued'?'queued':current.state==='occupied'?(r.state==='accepted'?'queued':'running'):'attention';
     extra={...await logActivity(store,ref.id),reason:current.reason??null};
    }else{
     r=JSON.parse(await privateRead(join(parent,'direct-computer-'+ref.project,ref.id+'.json'),32768));
     if(r.operationId!==ref.id)throw Error('receipt_mismatch');
     const isActive=queue.native.active?.project===ref.project&&queue.native.active?.operationId===ref.id;
     status=r.state==='finished'?'attention':isActive?'running':'queued';
     if(r.state==='finished')extra.reason=r.result?.reason??'native_outcome_requires_review';
     if(isActive&&r.state!=='finished'&&Number.isSafeInteger(r.runnerPid)){
      try{process.kill(r.runnerPid,0);}catch(e){if(e.code==='ESRCH'){status='attention';extra.reason='project_runner_exited';}else throw e;}
     }
     extra.phaseKey='computer';
    }
    const canStop=ref.kind==='execution'&&status==='running'&&r.input?.workspace_mode==='current'&&
     r.input?.action==='repository_task'&&!r.lifecycle&&!r.lifecycleApproval&&r.input?.task_file!==ALICE_RESTART_TASK&&Number.isSafeInteger(r.steps?.at(-1)?.processId);
    const row={...baseRow(r,ref.project,ref.kind,names[ref.project]),...extra,status,canStop,canRecover:ref.kind==='execution'&&status==='attention'&&repositoryTaskRecoveryApplicable(r),queuePosition:ref.queuePosition??(status==='queued'?0:null)};
    rows.push(row);watched.set(key,{...ref,row});
   }catch{warnings.push('receipt');rows.push({id:key,operationId:ref.id,project:ref.project,projectName:names[ref.project],kind:ref.kind,titleKey:'task',status:'attention',reason:'receipt_unavailable',completedSteps:0});}
  }
  // Only remember tasks observed during this app session. Old unleased running
  // receipts and historical review items cannot masquerade as current work.
  for(const [key,ref] of watched){
   if(active.has(key))continue;
   ref.terminalObservedAt??=now();
   if(now()-ref.terminalObservedAt>=120000){watched.delete(key);continue;}
   try{
    const r=ref.kind==='execution'?await new ProjectExecutionStore(bs[ref.project],{parent}).get(ref.id):JSON.parse(await privateRead(join(parent,'direct-computer-'+ref.project,ref.id+'.json'),32768));
    let status=r.state==='finished'?r.result?.state:r.state;
    if(!ended.has(status)||ref.kind==='execution'&&status==='inconclusive'){
     const recovery=ref.kind==='execution'?await repositoryTaskRecoveryReceipt(new ProjectExecutionStore(bs[ref.project],{parent}),ref.id):null;
     status=recovery?.lockReleased?'reviewed':'attention';
    }
    // Rebuild the entire projection from the final receipt. Carrying the live
    // row forward preserves stale step counts and stop permissions.
    rows.push({...baseRow(r,ref.project,ref.kind,names[ref.project]),
     status:status==='passed'||status==='returned'?'completed':status==='reviewed'?'reviewed':status==='attention'||status==='inconclusive'?'attention':'failed',
     reason:r.reason??r.result?.reason??(status==='attention'?ref.row.reason:null),canStop:false,canRecover:false,
     finishedAt:r.finishedAt??r.result?.finishedAt??ref.row.lastActivityAt});
   }catch{warnings.push('receipt');}
  }
  while(watched.size>20)watched.delete(watched.keys().next().value);
  const rank={attention:0,running:1,queued:2,failed:3,reviewed:4,completed:5};
  rows.sort((a,b)=>rank[a.status]-rank[b.status]||String(a.startedAt??'').localeCompare(String(b.startedAt??'')));
  return {schemaVersion:1,at:new Date(now()).toISOString(),transport:transport.state,ollama:engine,tasks:rows.slice(0,12),
   counts:Object.fromEntries(['running','queued','attention'].map(s=>[s,rows.filter(r=>r.status===s).length])),warnings:[...new Set(warnings)],readOnly:true};
 };
 return ()=>polling??(polling=sample().finally(()=>{polling=null;}));
}
