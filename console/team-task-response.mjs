// A delivery acknowledgment is not evidence that the Chat response ended.
export function createTeamTaskResponse({execution,send,verifyCompletion}={}){
 if(!execution||typeof send!=='function'||typeof verifyCompletion!=='function')throw Error('task_response_dependencies_required');
 return {
  async send(input){
   const s=input.scope;
   const lane=execution.reserve({projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,kind:'task',workKey:'task:'+s.dispatchId});
   if(lane.state!=='reserved')throw Error('task_response_already_attempted');
   execution.transition(s.projectKey,lane.id,{generation:s.generation,expectedState:'reserved',state:'running',verified:true});
   let receipt;
   try{receipt=await send(input);
    if(await verifyCompletion(lane,receipt)===true)execution.transition(s.projectKey,lane.id,{generation:s.generation,expectedState:'running',state:'settled',verified:true});
   }catch(e){
    execution.transition(s.projectKey,lane.id,{generation:s.generation,expectedState:'running',state:'uncertain'});throw e;
   }
   return receipt;
  },
  async reconcile(projectKey,id,receipt){
   const lane=execution.get(projectKey,id);
   if(!lane||lane.kind!=='task'||!['running','uncertain'].includes(lane.state)||await verifyCompletion(lane,receipt)!==true)throw Error('task_response_completion_unverified');
   return execution.transition(projectKey,id,{generation:lane.generation,expectedState:lane.state,state:'settled',verified:true});
  }
 };
}
