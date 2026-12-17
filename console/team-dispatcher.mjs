// Trusted adapters must implement durable, idempotent lease acquisition.
// An uncertain send is never retried automatically.
export function createTeamDispatcher({dispatches,acquireLeases,verifyLeases,buildContext,send,verifyAck}={}){
 if(!dispatches||[acquireLeases,verifyLeases,buildContext,send,verifyAck].some(f=>typeof f!=='function'))throw new Error('dispatcher_dependencies_required');
 return {
  async dispatch(plan){
   const r=dispatches.reserve(plan);
   if(r.state!=='reserved')return {dispatch:r,deliveryAttempted:false};
   const scope={projectKey:r.project_key,dispatchId:r.id,taskId:r.task_id,memberId:r.member_id,generation:r.generation,taskRevision:r.task_revision};
   const leases=await acquireLeases(scope);
   if(await verifyLeases(scope,leases)!==true)throw new Error('dispatch_leases_unverified');
   const context=await buildContext(scope,leases);
   if(!context||typeof context!=='object')throw new Error('dispatch_context_required');
   if(await verifyLeases(scope,leases)!==true)throw new Error('dispatch_leases_changed');
   // Compare-and-set prevents two concurrent callers from sending.
   dispatches.transition(scope.projectKey,r.id,{expectedState:'reserved',state:'sending',generation:r.generation,verified:true});
   let acknowledged=false;
   try{
    const receipt=await send({scope,context,deliveryKey:r.id});
    acknowledged=await verifyAck(scope,receipt)===true;
   }catch{
    // Transport failure is not proof that delivery did not occur.
   }
   const next=dispatches.transition(scope.projectKey,r.id,{expectedState:'sending',state:acknowledged?'acknowledged':'uncertain',generation:r.generation,verified:acknowledged});
   return {dispatch:next,deliveryAttempted:true};
  },
  async reconcileAcknowledgment(projectKey,id,receipt){
   const r=dispatches.get(projectKey,id);
   if(!['sending','uncertain'].includes(r.state))throw new Error('dispatch_not_reconcilable');
   const scope={projectKey,dispatchId:id,taskId:r.task_id,memberId:r.member_id,generation:r.generation,taskRevision:r.task_revision};
   if(await verifyAck(scope,receipt)!==true)throw new Error('dispatch_ack_unverified');
   return dispatches.transition(projectKey,id,{expectedState:r.state,state:'acknowledged',generation:r.generation,verified:true});
  }
 };
}
