// Native companion's reviewed local action; never signals a process or retries work.
import {operationId as validOperation} from './computer-task-store.mjs';
import {reconcileRepositoryTask} from './repository-task-recovery.mjs';
export async function localTaskRecovery({mode,project,operationId,reviewDigest},{binding,store,reconcile=reconcileRepositoryTask}={}){
 if(!['inspect','resolve'].includes(mode)||project!==binding?.projectKey||!validOperation.test(operationId??'')||
  (mode==='inspect'?reviewDigest!==undefined:!/^[a-f0-9]{64}$/.test(reviewDigest??'')))
  return {state:'blocked',reason:'invalid_local_recovery_request',canRecover:false,lockReleased:false};
 const result=await reconcile({mode,operation_id:operationId,...(mode==='resolve'?{review_digest:reviewDigest,acknowledge_effects_unverified:true}:{})},{binding,store});
 if(result.state==='review_ready')return {state:'confirmation_required',canRecover:true,operationId,reviewDigest:result.review_digest,
  effectsVerified:false,taskRepeated:false,ignoredAppleServiceCount:result.evidence?.evidence?.ignoredAppleServices?.length??0};
 return {state:result.state,reason:result.reason,canRecover:false,lockReleased:result.lockReleased===true,
  effectsVerified:false,taskRepeated:false,originalReceiptPreserved:result.originalReceiptPreserved===true,
  blockingProcesses:result.processEvidence?.scopedProcessDetails??[]};
}
