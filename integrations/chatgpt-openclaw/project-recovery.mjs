import {reconciliationTool as aliceTool,reconcileAliceLifecycle} from './alice-lifecycle-recovery.mjs';
import {reconcileRepositoryTask} from './repository-task-recovery.mjs';
import {ALICE_RESTART_TASK} from './alice-lifecycle-policy.mjs';
export const reconciliationTool={...aliceTool,
 description:'Model-free recovery while project_execution_busy. mode=inspect reviews an inconclusive repository_task timeout or an orphan running script whose runner has exited against its exact receipt, source, log and process evidence; Alice restart retains its existing separate lifecycle checks. No job is rerun. After independently reviewing original scripts/logs and possible detached/remote effects, mode=resolve requires the fresh review_digest and acknowledges the inspect-returned effects-unverified/no-replay contract. New clients may also set acknowledge_effects_unverified=true; older clients need no additional field. It rechecks source/HEAD/process exit and releases only the matching lease with a separate immutable-receipt audit. Never deletes arbitrary locks or marks work successful. reviewed_cwd_pids may identify independently reviewed pre-existing processes; their exact identity/start-before-task is rechecked. Git tasks are excluded.',
 inputSchema:{...aliceTool.inputSchema,properties:{...aliceTool.inputSchema.properties,
  acknowledge_effects_unverified:{type:'boolean',description:'Optional explicit acknowledgment after independent script/log/effects review. If omitted, only a fresh inspect digest explicitly bound to the effects-unverified/no-replay contract can resolve; false is rejected.'},
  reviewed_cwd_pids:{type:'array',items:{type:'integer',minimum:2},maxItems:64,uniqueItems:true,description:'Only independently reviewed processes predating the original task; never the task process itself.'}}}};
export async function reconcileProjectExecution(args,{binding,store,repository=reconcileRepositoryTask,lifecycle=reconcileAliceLifecycle,...options}={}){
 if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!['mode','operation_id','review_digest','acknowledge_effects_unverified','reviewed_cwd_pids'].includes(k)))return {state:'blocked',reason:'invalid_task_recovery_input',lockReleased:false};
 const {reviewed_cwd_pids:reviewedCwdPids=[],...request}=args;
 if(!Array.isArray(reviewedCwdPids)||reviewedCwdPids.length>64||new Set(reviewedCwdPids).size!==reviewedCwdPids.length||reviewedCwdPids.some(p=>!Number.isSafeInteger(p)||p<2))return {state:'blocked',reason:'invalid_reviewed_cwd_pids',lockReleased:false};
 const r=await store.get(args.operation_id);
 if(r?.input?.task_file===ALICE_RESTART_TASK){
  if(reviewedCwdPids.length||request.acknowledge_effects_unverified!==undefined)return {state:'blocked',reason:'invalid_lifecycle_recovery_input',lockReleased:false};
  return lifecycle(request,{binding,store,...options});
 }
 return repository(request,{binding,store,reviewedCwdPids,...options,digestAcknowledgment:true});
}
