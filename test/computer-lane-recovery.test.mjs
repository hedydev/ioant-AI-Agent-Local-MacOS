import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,realpath,rm,readFile,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createHash} from 'node:crypto';
import {computerTaskResult} from '../integrations/chatgpt-openclaw/computer-agent.mjs';
import {ComputerTaskStore} from '../integrations/chatgpt-openclaw/computer-task-store.mjs';
import {InferenceLane} from '../integrations/chatgpt-openclaw/inference-lane.mjs';
import {recoverComputerLane,reviewedNativeSettlement} from '../integrations/chatgpt-openclaw/computer-lane-recovery.mjs';
async function fixture(t,{cliFailure=false}={}){
 const parent=await realpath(await mkdtemp(join(tmpdir(),'lane-review-')));t.after(()=>rm(parent,{recursive:true,force:true}));
 const binding={projectKey:'example',agentId:'example'},store=new ComputerTaskStore(join(parent,'direct-computer-example'),parent),lane=new InferenceLane(parent),operationId='recovery_test_0001';
 const input={operation_id:operationId,conversation_key:'review_conversation',message:'private task must not leak'};
 const digest=createHash('sha256').update(JSON.stringify([binding.projectKey,binding.agentId,input.conversation_key,input.message])).digest('hex');
 const slot=await lane.reserve(binding.projectKey,operationId);await lane.acquire(slot);await store.begin(operationId,digest,{project:binding.projectKey,agent:binding.agentId,input,slot});await store.progress(operationId,digest,'agent_running',{runnerPid:999999});await store.finish(operationId,digest,{state:'inconclusive',inferenceLaneHeld:true,...(cliFailure?{reason:'agent_cli_failed',cli:{exitCode:1,timedOut:false,captureLimitExceeded:false}}:{})});
 const probe=async key=>({key,sessionId:'original-native-session',status:'timeout',hasActiveRun:false,activeRunIds:[],updatedAt:Date.now()});
 // Stable native settlement fingerprint across inspect / resolve.
 const nativeAt=Date.now(),options={binding,store,lane,probe:async key=>({...await probe(key),updatedAt:nativeAt}),exited:()=>true};return {options,operationId,store,lane};
}
test('reviewed native settlement releases only the exact lane and preserves original receipts',async t=>{
 const f=await fixture(t),before=await readFile(f.store.path(f.operationId),'utf8');
 const waiting=await f.lane.reserve('other','other_queue_0001');
 const review=await recoverComputerLane({mode:'inspect',operationId:f.operationId},f.options);assert.equal(review.state,'review_ready');assert.equal(JSON.stringify(review).includes('private task'),false);
 assert.equal((await f.lane.snapshot()).activeOrUnsettled,true);
 const r=await recoverComputerLane({mode:'resolve',operationId:f.operationId,reviewDigest:review.reviewDigest},f.options);
 assert.equal(r.state,'released');assert.equal(r.effectsVerified,false);assert.equal(r.executionInvoked,false);assert.equal(await readFile(f.store.path(f.operationId),'utf8'),before);assert.equal((await f.lane.snapshot()).admittedJobs,1);assert.equal((await f.lane.read('slot-'+waiting.slot+'.json')).operationId,'other_queue_0001');
 const audit=JSON.parse(await readFile(join(f.store.dir,'lane-recovery',f.operationId+'.audit.json'),'utf8'));assert.equal(audit.state,'released');assert.equal(audit.nativeCompletion,'timeout');
 const view=await computerTaskResult({operation_id:f.operationId},{store:f.store});
 assert.equal(view.state,'inconclusive');assert.equal(view.receiptInferenceLaneHeld,true);assert.equal(view.inferenceLaneHeld,false);assert.equal(view.laneReconciliation.effectsVerified,false);
});
test('a malformed or changed release audit cannot hide an original lane hold',async t=>{
 const f=await fixture(t);const review=await recoverComputerLane({mode:'inspect',operationId:f.operationId},f.options);
 await recoverComputerLane({mode:'resolve',operationId:f.operationId,reviewDigest:review.reviewDigest},f.options);
 const path=join(f.store.dir,'lane-recovery',f.operationId+'.audit.json'),a=JSON.parse(await readFile(path,'utf8'));a.evidence.receiptSha='0'.repeat(64);await writeFile(path,JSON.stringify(a),{mode:0o600});
 const view=await computerTaskResult({operation_id:f.operationId},{store:f.store});assert.equal(view.inferenceLaneHeld,true);assert.equal(view.laneReconciliation.state,'unverified');
});
test('live runners and active or missing native evidence never release a lease',async t=>{
 const f=await fixture(t);
 await assert.rejects(recoverComputerLane({mode:'inspect',operationId:f.operationId},{...f.options,exited:()=>false}),/not_settled/);
 await assert.rejects(recoverComputerLane({mode:'inspect',operationId:f.operationId},{...f.options,probe:async key=>({key,status:'running',hasActiveRun:true,activeRunIds:['active']})}),/not_settled/);
 await assert.rejects(recoverComputerLane({mode:'inspect',operationId:f.operationId},{...f.options,probe:async()=>{throw Error('native_unavailable');}}),/native_unavailable/);
 assert.equal((await f.lane.snapshot()).activeOrUnsettled,true);
});
test('wrong review, changed native evidence and expiry block resolution without taking over',async t=>{
 const f=await fixture(t),request={mode:'inspect',operationId:f.operationId};const review=await recoverComputerLane(request,f.options);
 await assert.rejects(recoverComputerLane({mode:'resolve',operationId:f.operationId,reviewDigest:'wrong'},f.options),/review_expired_or_changed/);
 await assert.rejects(recoverComputerLane({mode:'resolve',operationId:f.operationId,reviewDigest:review.reviewDigest},{...f.options,now:()=>Date.now()+360000}),/review_expired_or_changed/);
 await assert.rejects(recoverComputerLane({mode:'resolve',operationId:f.operationId,reviewDigest:review.reviewDigest},{...f.options,probe:async key=>({...await f.options.probe(key),sessionId:'replacement'})}),/review_expired_or_changed/);
 assert.equal((await f.lane.snapshot()).activeOrUnsettled,true);
});

test('a missing native session only settles a failed CLI after verified Gateway replacement',async t=>{
 const f=await fixture(t,{cliFailure:true}),record=await f.store.get(f.operationId);
 const finished=Date.parse(record.finishedAt),generation={pid:12345,startedAt:finished+1000};
 const query=async()=>null,gateway=async()=>generation;
 const options={...f.options,probe:(key,original)=>reviewedNativeSettlement(key,original,{query,gateway})};
 const request={mode:'inspect',operationId:f.operationId};
 const review=await recoverComputerLane(request,options);
 assert.equal(review.evidence.native.status,'gateway_replaced');
 assert.equal(review.evidence.native.sessionMissing,true);
 assert.equal((await f.lane.snapshot()).admittedJobs,1);
 await assert.rejects(reviewedNativeSettlement('exact',record,{query,gateway:async()=>({...generation,startedAt:finished})}),/not_settled/);
 let reads=0;
 await assert.rejects(reviewedNativeSettlement('exact',record,{query,gateway:async()=>({...generation,pid:++reads+12345})}),/gateway_generation_changed/);
 reads=0;
 await assert.rejects(reviewedNativeSettlement('exact',record,{query:async()=>++reads===1?null:{status:'running'},gateway}),/not_settled/);
 await assert.rejects(reviewedNativeSettlement('exact',{...record,result:{reason:'agent_run_timeout'}},{query,gateway}),/not_settled/);
 const original=await readFile(f.store.path(f.operationId),'utf8');
 const result=await recoverComputerLane({...request,mode:'resolve',reviewDigest:review.reviewDigest},options);
 assert.equal(result.nativeCompletion,'gateway_replaced');
 assert.equal(result.effectsVerified,false);
 assert.equal(await readFile(f.store.path(f.operationId),'utf8'),original);
 assert.equal((await f.lane.snapshot()).state,'idle');
});
