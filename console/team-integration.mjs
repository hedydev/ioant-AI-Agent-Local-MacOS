// Integration coordinator. All adapters are trusted internal services.
// The target ref update must be compare-and-swap, not a force push.
export function createTeamIntegration({reviews,withProjectLock,inspectTarget,inspectCandidate,verifyEvidence,updateTarget,recordIntent,recordOutcome}={}){
 if(!reviews||[withProjectLock,inspectTarget,inspectCandidate,verifyEvidence,updateTarget,recordIntent,recordOutcome].some(f=>typeof f!=='function'))throw new Error('integration_dependencies_required');
 const sha=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
 return {
  async integrate({projectKey,reviewId,commit,baseCommit,operationId}){
   if(!sha(commit)||!sha(baseCommit)||commit===baseCommit||typeof operationId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(operationId))throw new Error('invalid_integration');
   return withProjectLock(projectKey,async()=>{
    const gate=reviews.gate(projectKey,reviewId,{commit,baseCommit});
    if(!gate.eligible||await verifyEvidence(gate.review)!==true)throw new Error('integration_gate_closed');
    const target=await inspectTarget(projectKey);
    if(target?.verified!==true||target.commit!==baseCommit)throw new Error('integration_base_changed');
    const candidate=await inspectCandidate({projectKey,reviewId,commit,baseCommit});
    if(candidate?.verified!==true||candidate.commit!==commit||candidate.baseCommit!==baseCommit||candidate.fastForward!==true||candidate.frozen!==true)throw new Error('integration_candidate_unverified');
    const intent={projectKey,reviewId,commit,baseCommit,operationId,targetRef:target.ref};
    const admission=await recordIntent(intent);
    if(admission?.created!==true)return {state:'reconciliation_required',operationId};
    let state='uncertain';
    try{
     const result=await updateTarget({...intent,expectedOldCommit:baseCommit});
     const observed=await inspectTarget(projectKey);
     if(result?.verified===true&&observed?.verified===true&&observed.ref===target.ref&&observed.commit===commit)state='integrated';
    }catch{
     // A transport error cannot prove the ref update failed.
    }
    await recordOutcome({...intent,state});
    return {state,operationId};
   });
  }
 };
}
