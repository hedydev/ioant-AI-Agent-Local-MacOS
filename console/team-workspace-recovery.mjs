export function createTeamWorkspaceRecovery({store,authorizeOperator,verifySettlement,withRecoveryExclusion}={}){
 if(!store||[authorizeOperator,verifySettlement,withRecoveryExclusion].some(f=>typeof f!=='function'))throw Error('workspace_recovery_dependencies_required');
 return async function recover(principal,{scope,evidenceId}={}){
  if(typeof evidenceId!=='string'||!evidenceId.length||evidenceId.length>256||await authorizeOperator(principal,scope)!==true)throw Error('workspace_recovery_denied');
  return withRecoveryExclusion(scope,async()=>{
   const record=store.recoveryRecord(scope);
   if(!record)return {state:'already_released'};
   const proof=await verifySettlement({scope,record,evidenceId});
   if(proof?.verified!==true||proof.executionSettled!==true||proof.oldAccessRevoked!==true||proof.workReconciled!==true||proof.token!==record.token)throw Error('workspace_recovery_unverified');
   if(await authorizeOperator(principal,scope)!==true)throw Error('workspace_recovery_denied');
   if(!store.release(scope,record.token))throw Error('workspace_recovery_conflict');
   return {state:'released',evidenceId};
  });
 };
}
