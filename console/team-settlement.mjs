// Trusted adapters must be idempotent and serialized by dispatch identity.
// Never release capacity solely on a Chat message claiming completion.
export function createTeamSettlement({dispatches,tasks,withSettlementLock,verifyAcceptance,freezeWorkspace,revokeTaskAccess,releaseMember}={}){
 if(!dispatches||!tasks||[withSettlementLock,verifyAcceptance,freezeWorkspace,revokeTaskAccess,releaseMember].some(f=>typeof f!=='function'))throw new Error('settlement_dependencies_required');
 return {
  async settle({projectKey,dispatchId,evidenceId}){
   return withSettlementLock(projectKey,dispatchId,async()=>{
    const d=dispatches.get(projectKey,dispatchId);
    if(d.state==='settled')return {state:'settled',replayed:true};
    if(d.state!=='acknowledged')throw new Error('dispatch_not_settleable');
    const t=tasks.get(projectKey,d.task_id);
    if(t.state!=='completed'||t.memberId!==d.member_id||t.evidenceId!==evidenceId)throw new Error('task_acceptance_missing');
    const scope={projectKey,dispatchId,taskId:d.task_id,memberId:d.member_id,generation:d.generation,evidenceId};
    if(await verifyAcceptance(scope,t)!==true)throw new Error('acceptance_unverified');
    if(await freezeWorkspace(scope)!==true)throw new Error('workspace_freeze_unverified');
    if(await revokeTaskAccess(scope)!==true)throw new Error('task_revocation_unverified');
    // Release must be conditional on the exact dispatch lease, including
    // generation, and return success on replay of an already released lease.
    if(await releaseMember(scope)!==true)throw new Error('member_release_unverified');
    const result=dispatches.transition(projectKey,dispatchId,{expectedState:'acknowledged',state:'settled',generation:d.generation,verified:true});
    return {state:result.state,dispatchId};
   });
  }
 };
}
