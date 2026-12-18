// Provider adapters must independently authenticate recipient and receipts.
// No retry after an ambiguous send; reconciliation is required.
export function createLeaderDelivery({requests,execution,reportPending,resolveRecipient,send,verifyDelivery,verifyCompletion}){
 if(!requests||!execution||![resolveRecipient,send,verifyDelivery,verifyCompletion].every(f=>typeof f==='function'))throw Error('leader_delivery_dependencies_required');
 const eligible=(m,p,id,g)=>m?.verified===true&&m.projectKey===p&&m.id===id&&m.generation===g&&m.role==='lead'&&m.state==='idle'&&m.responseIdle===true;
 return {
 async deliver({projectKey,memberId,generation,requestId,revision,reportRevision=null}){
  const pending=()=>{if(reportRevision!==null)return reportPending?.(projectKey,requestId,revision,reportRevision)===true;const r=requests.get(projectKey,requestId);return r&&r.revision===revision&&['submitted','revision_requested'].includes(r.state);};
  if(!pending()||!eligible(await resolveRecipient(projectKey,memberId),projectKey,memberId,generation))return {state:'queued',deliveryAttempted:false};
  let lane;
  try{lane=execution.reserve({projectKey,memberId,generation,kind:'instruction',workKey:'product:'+requestId+':'+revision+(reportRevision===null?'':':report:'+reportRevision)});}
  catch(e){if(e.message==='employee_response_busy')return {state:'queued',deliveryAttempted:false};throw e;}
  if(lane.state!=='reserved')return {state:lane.state,executionId:lane.id,deliveryAttempted:false};
  if(!eligible(await resolveRecipient(projectKey,memberId),projectKey,memberId,generation)||!pending()){
   execution.transition(projectKey,lane.id,{generation,expectedState:'reserved',state:'cancelled',verified:true});return {state:'cancelled',deliveryAttempted:false};
  }
  execution.transition(projectKey,lane.id,{generation,expectedState:'reserved',state:'running',verified:true});
  try{
   const receipt=await send({projectKey,memberId,generation,deliveryKey:lane.id,requestId,revision,instruction:reportRevision===null?'Read pending product requests using openclaw_team_product_requests and submit a proposal using openclaw_team_propose_plan. Do not approve or execute the proposal.':'Read delivery status using openclaw_team_product_delivery_status for request '+requestId+' and submit a delivery report using openclaw_team_submit_product_report. Do not approve or deploy.'});
   if(await verifyDelivery(lane,receipt)!==true)throw Error('leader_delivery_unverified');
   if(await verifyCompletion(lane,receipt)===true){execution.transition(projectKey,lane.id,{generation,expectedState:'running',state:'settled',verified:true});return {state:'settled',executionId:lane.id,deliveryAttempted:true};}
   return {state:'running',executionId:lane.id,deliveryAttempted:true};
  }catch{execution.transition(projectKey,lane.id,{generation,expectedState:'running',state:'uncertain'});return {state:'uncertain',executionId:lane.id,deliveryAttempted:true};}
 },
 async reconcile(projectKey,id,receipt){
  const lane=execution.get(projectKey,id);
  if(!lane||lane.kind!=='instruction'||!lane.work_key.startsWith('product:')||!['running','uncertain'].includes(lane.state)||await verifyCompletion(lane,receipt)!==true)throw Error('leader_completion_unverified');
  return execution.transition(projectKey,id,{generation:lane.generation,expectedState:lane.state,state:'settled',verified:true});
 }
 };
}
