import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,chmod,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ProjectExecutionStore} from '../integrations/chatgpt-openclaw/project-execution-store.mjs';
import {taskStop} from '../integrations/chatgpt-openclaw/task-stop.mjs';
async function fixture(t){
 const parent=await realpath(await mkdtemp(join(tmpdir(),'task-stop-')));await chmod(parent,0o700);t.after(()=>rm(parent,{recursive:true,force:true}));
 const binding={projectKey:'stop-fixture',agentId:'stop-fixture'},store=new ProjectExecutionStore(binding,{parent});
 const {record}=await store.begin({operation_id:'stop_operation_0001',action:'repository_task',workspace_mode:'current',task_file:'.openclaw/tasks/build.json'},'d'.repeat(64));
 await store.save({...record,state:'running',runnerPid:99999991,startedAt:new Date().toISOString(),steps:[{name:'build',state:'running',capability:'script',processId:99999992,startedAt:new Date().toISOString()}]});await store.writeLog(record.operationId,'original log\n');
 const runner={pid:99999991,started:'original',command:'node'},leader={pid:99999992,started:'original-child',command:'bash'};
 let live=true,stubborn=false,reused=false;
 const initial={runner,leader,group:[leader],groupId:leader.pid,runnerGone:false,groupGone:false};
 const signals=[];
 const options={binding,store,verify:async()=>initial,probe:async()=>live?{...initial,runner:reused?{...runner,started:'reused'}:runner}: {group:[],groupId:leader.pid,runnerGone:true,groupGone:true},
  signal:(pid,s)=>{signals.push([pid,s]);if(!stubborn||s==='SIGKILL')live=false;},pause:async()=>{},reconcile:async()=>({state:'blocked',reason:'review_required'})};
 const args={mode:'inspect',operationId:record.operationId};
 return {store,record,options,args,signals,setStubborn:v=>stubborn=v,setReused:v=>reused=v};
}
test('inspection never signals; cancellation targets only verified command group and retains uncertain lock',async t=>{
 const c=await fixture(t),raw=await readFile(c.store.path(c.record.operationId),'utf8');
 const preview=await taskStop(c.args,c.options);assert.equal(preview.canStop,true);assert.deepEqual(c.signals,[]);
 const result=await taskStop({...c.args,mode:'stop',reviewDigest:preview.reviewDigest},c.options);
 assert.equal(result.state,'stopped_review_required');assert.deepEqual(c.signals,[[ -99999992,'SIGTERM' ]]);
 assert.equal(await readFile(c.store.path(c.record.operationId),'utf8'),raw);
 assert.equal(await readFile(join(c.store.dir,'task-cancellation',c.record.operationId+'.original.log'),'utf8'),'original log\n');
 assert.equal(await c.store.owns(c.record.operationId,c.record.digest),true);
 assert.equal((await taskStop({...c.args,mode:'stop',reviewDigest:preview.reviewDigest},c.options)).cached,true);assert.equal(c.signals.length,1);
});
test('verified survivors escalate only after graceful deadline, without replaying work',async t=>{
 const c=await fixture(t);c.setStubborn(true);const p=await taskStop(c.args,c.options);
 const result=await taskStop({...c.args,mode:'stop',reviewDigest:p.reviewDigest},c.options);
 assert.equal(result.forceRequested,true);assert.deepEqual(c.signals,[[-99999992,'SIGTERM'],[-99999992,'SIGKILL']]);assert.equal(result.taskRepeated,false);
});
test('expired review, changed step, lifecycle task and unknown command group never signal',async t=>{
 for(const change of ['expiry','step','lifecycle','unknown']){
  const c=await fixture(t),p=await taskStop(c.args,c.options);
  if(change==='step')await c.store.save({...await c.store.get(c.record.operationId),steps:[{name:'new',state:'running',processId:99999993}]});
  if(change==='lifecycle')await c.store.save({...await c.store.get(c.record.operationId),lifecycleApproval:{}});
  if(change==='unknown')await c.store.save({...await c.store.get(c.record.operationId),steps:[{name:'build',state:'running'}]});
  const result=await taskStop({...c.args,mode:'stop',reviewDigest:p.reviewDigest},{...c.options,...(change==='expiry'?{now:()=>Date.now()+61000}:{})});
  assert.equal(result.state,'blocked');assert.deepEqual(c.signals,[]);assert.equal(await c.store.owns(c.record.operationId,c.record.digest),true);
 }
});
test('changed process identity between preview and confirmation is never signalled',async t=>{
 const c=await fixture(t),p=await taskStop(c.args,c.options);
 const r=await taskStop({...c.args,mode:'stop',reviewDigest:p.reviewDigest},{...c.options,verify:async()=>({runner:{pid:99999991,started:'reused',command:'node'},leader:{pid:99999992,started:'original-child',command:'bash'}})});
 assert.equal(r.state,'blocked');assert.deepEqual(c.signals,[]);
});

test('real detached command group can be stopped without signalling an unrelated process',async t=>{
 const {spawn}=await import('node:child_process');
 const {writeFile}=await import('node:fs/promises');
 const {verifiedLive}=await import('../integrations/chatgpt-openclaw/task-stop.mjs');
 const c=await fixture(t),job=join(c.store.parent,'fixture-runner.mjs');
 await writeFile(job,`import {spawn} from 'node:child_process';
 const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{detached:true,stdio:'ignore'});
 child.once('spawn',()=>console.log(JSON.stringify({pid:child.pid})));
 child.once('exit',()=>process.exit(0));\n`);
 const runner=spawn(process.execPath,[job,c.binding?.projectKey??'stop-fixture',c.record.operationId],{stdio:['ignore','pipe','ignore']});
 let childPid;
 t.after(()=>{try{if(childPid)process.kill(-childPid,'SIGKILL');}catch{}try{runner.kill('SIGKILL');}catch{}});
 childPid=await new Promise((ok,bad)=>{runner.stdout.once('data',b=>{try{ok(JSON.parse(b.toString()).pid);}catch(e){bad(e);}});runner.once('error',bad);});
 const r=await c.store.get(c.record.operationId);r.runnerPid=runner.pid;r.startedAt=new Date().toISOString();r.steps[0].processId=childPid;r.steps[0].startedAt=r.startedAt;await c.store.save(r);
 const {stopProcessEvidence}=await import('../integrations/chatgpt-openclaw/task-stop.mjs');
 const options={binding:c.options.binding,store:c.store,probe:stopProcessEvidence,verify:(r,opts)=>verifiedLive(r,{...opts,jobScript:job}),reconcile:async()=>({state:'blocked'})};
 const preview=await taskStop(c.args,options);assert.equal(preview.canStop,true,JSON.stringify(preview));
 const result=await taskStop({...c.args,mode:'stop',reviewDigest:preview.reviewDigest},options);
 assert.equal(result.state,'stopped_review_required',JSON.stringify(result));
 assert.equal(result.finalEvidence.runnerGone,true);assert.equal(result.finalEvidence.groupGone,true);
 assert.deepEqual(result.signalRequests.map(s=>s.pid),[-childPid]);
 process.kill(process.pid,0);
});

test('cancellation cannot release or signal a newer task lease',async t=>{
 const c=await fixture(t),p=await taskStop(c.args,c.options);
 const options={...c.options,reconcile:async()=>{
  await c.store.release(c.record.operationId,c.record.digest);
  await c.store.begin({...c.record.input,operation_id:'newer_task_operation_0002'},'e'.repeat(64));
  return {state:'blocked'};
 }};
 const r=await taskStop({...c.args,mode:'stop',reviewDigest:p.reviewDigest},options);
 assert.equal(r.state,'stopped');assert.equal(await c.store.owns('newer_task_operation_0002','e'.repeat(64)),true);
 const cached=await taskStop({...c.args,mode:'stop',reviewDigest:p.reviewDigest},options);
 assert.equal(cached.cached,true);assert.deepEqual(c.signals,[[-99999992,'SIGTERM']]);
 assert.equal(await c.store.owns('newer_task_operation_0002','e'.repeat(64)),true);
});
