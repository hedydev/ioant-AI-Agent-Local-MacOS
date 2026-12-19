// Adapter receipts must independently establish delivery and response completion.
export function createTeamMessageDelivery({execution,resolveRecipient,send,verifyDelivery,verifyCompletion,allowDelivery=async()=>true}={}){
 if(!execution||![resolveRecipient,send,verifyDelivery,verifyCompletion,allowDelivery].every(f=>typeof f==='function'))throw Error('message_delivery_dependencies_required');
 return {
  async deliver(projectKey,message){
   if(message?.project!==projectKey||typeof message.id!=='string'||typeof message.recipient!=='string')throw Error('invalid_delivery_message');
   const member=await resolveRecipient(projectKey,message.recipient);
   if(member?.verified!==true||member.id!==message.recipient||member.projectKey!==projectKey||!['idle','waiting','working'].includes(member.state)||member.responseIdle!==true||await allowDelivery(projectKey,message,member.generation)!==true)return {state:'queued',deliveryAttempted:false};
   let lane;
   try{lane=execution.reserve({projectKey,memberId:member.id,generation:member.generation,kind:'message',workKey:'msg:'+message.id});}
   catch(e){if(e.message==='employee_response_busy')return {state:'queued',deliveryAttempted:false};throw e;}
   if(lane.state!=='reserved')return {state:lane.state,executionId:lane.id,deliveryAttempted:false};
   const current=await resolveRecipient(projectKey,member.id);
   if(current?.verified!==true||current.projectKey!==projectKey||current.id!==member.id||current.generation!==member.generation||!['idle','waiting','working'].includes(current.state)||current.responseIdle!==true||await allowDelivery(projectKey,message,member.generation)!==true){
    execution.transition(projectKey,lane.id,{generation:member.generation,expectedState:'reserved',state:'cancelled',verified:true});return {state:'cancelled',deliveryAttempted:false};
   }
   execution.transition(projectKey,lane.id,{generation:member.generation,expectedState:'reserved',state:'running',verified:true});
   try{
    const receipt=await send({projectKey,memberId:member.id,generation:member.generation,message,deliveryKey:lane.id});
    if(await verifyDelivery(lane,receipt)!==true)throw Error('delivery_unverified');
    if(await verifyCompletion(lane,receipt)===true){
     execution.transition(projectKey,lane.id,{generation:member.generation,expectedState:'running',state:'settled',verified:true});
     return {state:'settled',executionId:lane.id,deliveryAttempted:true};
    }
    return {state:'running',executionId:lane.id,deliveryAttempted:true};
   }catch{
    execution.transition(projectKey,lane.id,{generation:member.generation,expectedState:'running',state:'uncertain'});
    return {state:'uncertain',executionId:lane.id,deliveryAttempted:true};
   }
  },
  async reconcile(projectKey,id,receipt){
   const lane=execution.get(projectKey,id);
   if(!lane||lane.kind!=='message'||!['running','uncertain'].includes(lane.state)||await verifyCompletion(lane,receipt)!==true)throw Error('message_completion_unverified');
   return execution.transition(projectKey,id,{generation:lane.generation,expectedState:lane.state,state:'settled',verified:true});
  }
 };
}
