// Shared entry point for supported provider response dispatch.
export function createTeamResponseCoordinator({execution,resources,resolveProvider,verifyCompletion}={}){
 if(!execution||!resources||typeof resolveProvider!=='function'||typeof verifyCompletion!=='function')throw Error('response_coordinator_dependencies_required');
 return {
  async run(scope,send){
   if(typeof send!=='function')throw Error('response_sender_required');
   const provider=await resolveProvider(scope);
   if(provider?.verified!==true||provider.responseIdle!==true||provider.authorized!==true)return {state:'queued',attempted:false};
   let lane;
   try{lane=execution.reserve(scope);}catch(e){if(e.message==='employee_response_busy')return {state:'queued',attempted:false};throw e;}
   if(lane.state!=='reserved')return {state:lane.state,attempted:false,executionId:lane.id};
   let resource;
   try{resource=resources.acquire({id:lane.id,provider:provider.id,projectKey:scope.projectKey,memberId:scope.memberId,generation:scope.generation});}
   catch(e){if(e.message==='resource_capacity_exhausted')return {state:'queued',attempted:false,executionId:lane.id};throw e;}
   if(resource.state!=='active')throw Error('response_resource_not_active');
   execution.transition(scope.projectKey,lane.id,{generation:scope.generation,expectedState:'reserved',state:'running',verified:true});
   try{
    const receipt=await send({scope,deliveryKey:lane.id,providerId:provider.id});
    if(await verifyCompletion(lane,receipt)===true){
     resources.transition(lane.id,{expectedState:'active',state:'released',verified:true});
     execution.transition(scope.projectKey,lane.id,{generation:scope.generation,expectedState:'running',state:'settled',verified:true});
     return {state:'settled',attempted:true,executionId:lane.id};
    }
    return {state:'running',attempted:true,executionId:lane.id};
   }catch{
    execution.transition(scope.projectKey,lane.id,{generation:scope.generation,expectedState:'running',state:'uncertain'});
    resources.transition(lane.id,{expectedState:'active',state:'uncertain'});
    return {state:'uncertain',attempted:true,executionId:lane.id};
   }
  },
  async reconcile(projectKey,id,receipt){
   const lane=execution.get(projectKey,id);
   if(!lane||!['running','uncertain'].includes(lane.state)||await verifyCompletion(lane,receipt)!==true)throw Error('response_completion_unverified');
   const current=execution.get(projectKey,id);
   if(!current||current.state!==lane.state||current.generation!==lane.generation)throw Error('response_reconciliation_conflict');
   const resource=resources.get(id);
   if(!resource||resource.project!==projectKey||resource.member!==lane.member||resource.generation!==lane.generation||!['active','uncertain','released'].includes(resource.state))throw Error('response_resource_unverified');
   if(resource.state!=='released')resources.transition(id,{expectedState:resource.state,state:'released',verified:true});
   return execution.transition(projectKey,id,{generation:lane.generation,expectedState:lane.state,state:'settled',verified:true});
  }
 };
}
