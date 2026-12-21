// Observation only. No execution, lease change, retry, or task acceptance.
import {realpath,readdir,lstat} from 'node:fs/promises';
import {join,isAbsolute} from 'node:path';
import {readRepositoryTaskGrants} from '../integrations/chatgpt-openclaw/repository-task-policy.mjs';
import {currentExecutionStatus} from '../integrations/chatgpt-openclaw/execution-status.mjs';
import {ProjectExecutionStore,privateExecutionPath} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';

const operation=/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/;
const code=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{1,79}$/i.test(x)?x:null;
const time=x=>typeof x==='number'&&Number.isFinite(x)?x:Date.parse(x);
export function watchReceipt({receipt,job,execution,operationId,now=Date.now()}){
 const r=receipt,j=job,x=execution?.operationId===operationId?execution:null;
 const s=r?.steps?.at(-1);
 const started=time(s?.startedAt),cap=Number(s?.timeoutMs);
 const overdue=s?.state==='running'&&Number.isFinite(started)&&cap>=1000&&cap<=3600000&&now-started>cap+30000;
 let state='unverified',reason=null;
 if(j?.runnerExited||x?.runnerState==='exited'||['project_queue_runner_exited','project_runner_exited'].includes(x?.reason??r?.reason)){
  state='stopped';reason='runner_exited';
 }else if(s?.timedOut===true){
  state='timed_out';reason='step_timeout';
 }else if(r?.state==='passed'){
  state=x?.state==='review_required'?'review_required':'passed';reason=state==='review_required'?'retained_lease':null;
 }else if(['failed','blocked','inconclusive'].includes(r?.state)){
  state=r.state;reason=code(r.reason);
 }else if(j?.state==='queued'||r?.phase==='queued'&&!j?.active){
  state='queued';
 }else if(r?.state==='running'&&x?.state!=='unverified'){
  state=overdue?'overdue':'running';reason=overdue?'beyond_step_deadline':null;
 }else if(r?.state==='accepted'){
  state='starting';
 }else reason='receipt_unverified';
 const dt=Number.isFinite(started)?Math.max(0,now-started):null,finished=time(r?.finishedAt);
 return {operationId,state,reason,step:code(s?.name),elapsedMs:dt,
  queuePosition:j?.state==='queued'&&Number.isInteger(j.position)?j.position:null,
  exitCode:Number.isInteger(s?.exitCode)?s.exitCode:null,finishedAt:Number.isFinite(finished)?finished:null};
}
export async function watchScopes(targets,grants,canonical=realpath){
 const unique=new Map();
 for(const t of targets){
  if(!t||!code(t.projectKey)||!isAbsolute(t.path??''))continue;
  const a=unique.get(t.path)??[];a.push(t);unique.set(t.path,a);
 }
 const scopes=new Map();
 for(const [path,list] of unique){
  if(list.length!==1)continue;
  const matches=Object.entries(grants??{}).filter(([,g])=>g.repo===path);
  if(matches.length!==1)continue;
  const [[projectKey,g]]=matches;
  try{if(await canonical(path)===path)scopes.set(list[0].projectKey,{projectKey,agentId:g.agent,workspace:g.workspace,checkout:path});}catch{}
 }
 return scopes;
}
class ReadOnlyStore extends ProjectExecutionStore{
 async admit(){await privateExecutionPath(this.parent,true);await privateExecutionPath(this.dir,true);}
}
async function newest(store){
 const entries=await readdir(store.dir,{withFileTypes:true});
 const names=entries.filter(x=>x.isFile()&&x.name.endsWith('.json')&&operation.test(x.name.slice(0,-5)));
 if(names.length>1024)return [];
 const rows=[];
 for(let i=0;i<names.length;i+=24){
  const times=await Promise.all(names.slice(i,i+24).map(async e=>{
   try{const a=await lstat(join(store.dir,e.name));return a.isFile()?{id:e.name.slice(0,-5),mtime:a.mtimeMs}:null;}catch{return null;}
  }));rows.push(...times.filter(Boolean));
 }
 return rows.sort((a,b)=>b.mtime-a.mtime).slice(0,3).map(x=>x.id);
}
async function readScope(binding,entry,now){
 const store=new ReadOnlyStore(binding);
 try{await store.admit();}catch(e){if(e.code==='ENOENT')return {execution:{state:'idle',queue:{jobs:[]}},jobs:[],recent:[]};throw e;}
 const execution=await currentExecutionStatus(store);
 if(execution.state==='unverified')throw Error('execution_snapshot_unverified');
 const queue=execution.queue?.jobs??[];
 const jobs=queue.filter(j=>operation.test(j.operationId));
 const activeIds=new Set(jobs.map(j=>j.operationId));
 if(operation.test(execution.operationId??''))activeIds.add(execution.operationId);
 const previous=entry.jobs?.map(j=>j.operationId)??[];
 const scan=entry.lastScan===undefined||now-entry.lastScan>=45000;
 const candidates=scan?await newest(store):[];
 if(scan)entry.lastScan=now;
 const ids=[...new Set([...activeIds,...previous,...candidates,...(entry.recent??[]).map(r=>r.operationId)])].slice(0,14);
 const out=await Promise.all(ids.map(async id=>{
  const receipt=await store.get(id),job=jobs.find(j=>j.operationId===id);
  const isActive=activeIds.has(id);
  // A nearby final receipt is history, not permission to continue or accept work.
  if(!isActive&&!previous.includes(id)&&!['passed','failed','blocked','inconclusive'].includes(receipt?.state))return null;
  const row=watchReceipt({receipt,job,execution,operationId:id,now});
  if(!isActive&&['running','starting','queued'].includes(row.state)){row.state='unverified';row.reason='active_scope_missing';}
  return {active:isActive,row};
 }));
 return {execution,jobs:out.filter(x=>x?.active).map(x=>x.row),recent:out.filter(x=>x&&!x.active).map(x=>x.row).slice(0,3)};
}
const issues=new Set(['stopped','timed_out','overdue','failed','blocked','inconclusive','review_required','unverified']);
export function createOpenClawExecutionWatch({targets,clock=Date.now,loadGrants=()=>readRepositoryTaskGrants().projects,
 makeScopes=watchScopes,read=readScope}={}){
 const project=new Map();let timer=null,pending=null,running=false,publish=()=>{},nextCatalog=0,scopes=new Map(),catalogFailed=false;
 function get(key){
  const row=project.get(key);
  if(!row)return {state:catalogFailed?'unverified':'not_linked',jobs:[],recent:[],checkedAt:null};
  return {state:row.state,jobs:row.jobs??[],recent:row.recent??[],checkedAt:row.checkedAt??null};
 }
 async function tick(){
  const now=clock();
  if(now>=nextCatalog){
   nextCatalog=now+12000;
   try{
    const next=await makeScopes(targets(),loadGrants());
    for(const key of project.keys()){
     const before=scopes.get(key),after=next.get(key);
     if(!after||before?.projectKey!==after.projectKey||before?.agentId!==after.agentId||before?.checkout!==after.checkout)
      project.delete(key);
    }
    scopes=next;catalogFailed=false;
   }catch{catalogFailed=true;scopes=new Map();project.clear();return;}
  }
  for(const [key,scope] of scopes){
   const e=project.get(key)??{nextAt:0,failures:0,jobs:[],recent:[]};project.set(key,e);
   if(now<e.nextAt)continue;
   try{
    const r=await read(scope,e,now);
    e.state=r.jobs.some(j=>issues.has(j.state))?'review_required':r.jobs.length?'observing':'idle';
    e.checkedAt=now;e.failures=0;e.jobs=r.jobs;e.recent=r.recent;e.nextAt=now+(r.jobs.length?4000:12000);
    for(const row of [...r.jobs,...r.recent]){
     if(issues.has(row.state)&&(r.jobs.includes(row)||row.state==='unverified'||row.finishedAt&&now-row.finishedAt<900000))publish(key,row);
    }
   }catch{
    e.failures++;e.state='unverified';e.jobs=e.jobs.map(j=>({...j,state:'unverified',reason:'status_read_failed'}));
    e.nextAt=now+Math.min(30000,3000*2**e.failures);
    if(e.failures>=3)for(const j of e.jobs)publish(key,j);
   }
  }
 }
 async function run(){
  if(pending)return pending;
  const task=tick();pending=task;
  try{await task;}finally{if(pending===task)pending=null;}
 }
 return {get,run,start(onIssue){
  if(running)return;running=true;publish=onIssue??(()=>{});
  const loop=async()=>{try{await run();}catch{}finally{if(running){timer=setTimeout(loop,2500);timer.unref();}}};
  void loop();
 },async close(){running=false;clearTimeout(timer);await pending?.catch(()=>{});}};
}
