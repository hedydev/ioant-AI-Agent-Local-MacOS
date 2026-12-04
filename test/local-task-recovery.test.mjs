import test from 'node:test';import assert from 'node:assert/strict';
import {localTaskRecovery} from '../integrations/chatgpt-openclaw/local-task-recovery.mjs';
const binding={projectKey:'fixture-project'},operationId='recovery_fixture_0001',digest='a'.repeat(64);
test('native recovery requires inspect, fresh digest and exact project, and emits a separate effect acknowledgment',async()=>{
 const calls=[],options={binding,store:{},reconcile:async request=>{calls.push(request);return request.mode==='inspect'?{state:'review_ready',review_digest:digest,evidence:{evidence:{ignoredAppleServices:[{pid:123}]}}}:{state:'resolved',lockReleased:true,originalReceiptPreserved:true};}};
 const request={mode:'inspect',project:binding.projectKey,operationId};
 const preview=await localTaskRecovery(request,options);assert.equal(preview.canRecover,true);assert.equal(preview.reviewDigest,digest);assert.equal(preview.ignoredAppleServiceCount,1);assert.equal(calls[0].acknowledge_effects_unverified,undefined);
 assert.equal((await localTaskRecovery({...request,mode:'resolve'},options)).state,'blocked');
 assert.equal((await localTaskRecovery({...request,project:'other-project'},options)).state,'blocked');assert.equal(calls.length,1);
 const result=await localTaskRecovery({...request,mode:'resolve',reviewDigest:digest},options);assert.equal(result.state,'resolved');assert.equal(result.effectsVerified,false);assert.equal(result.taskRepeated,false);assert.equal(calls[1].acknowledge_effects_unverified,true);
});
test('unsafe process evidence remains blocked and is never promoted to a success/retry grant',async()=>{
 const result=await localTaskRecovery({mode:'inspect',project:binding.projectKey,operationId},{binding,store:{},reconcile:async()=>({state:'blocked',reason:'task_processes_not_quiescent',processEvidence:{scopedProcessDetails:[{pid:7,name:'xcodebuild'}]}})});
 assert.equal(result.canRecover,false);assert.equal(result.lockReleased,false);assert.equal(result.blockingProcesses[0].name,'xcodebuild');
});
