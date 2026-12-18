// A read-only scheduling intent. Actual delivery must acquire the shared
// employee response lane and verify the current provider session.
export function inspectLeaderQueue({requests,members,execution,projectKey}){
 const pending=requests.pendingLeader(projectKey);
 const lead=members.list(projectKey).find(m=>m.role==='lead');
 let state='empty';
 if(pending.length){
  if(!lead||!lead.session_key||!['idle','working'].includes(lead.state))state='waiting_binding';
  else if(execution.active(projectKey,lead.id)||lead.task_id||lead.state!=='idle')state='waiting_employee';
  else state='ready_for_delivery';
 }
 return {state,memberId:lead?.id??null,generation:lead?.generation??null,pending:pending.map(r=>{
  const deliveryKey='product:'+r.id+':'+r.revision;
  const lane=lead?execution.find?.(projectKey,lead.id,lead.generation,deliveryKey):null;
  return {id:r.id,revision:r.revision,state:r.state,updatedAt:r.updated_at,deliveryKey,deliveryState:lane?.state??'pending',executionId:lane?.id??null};
 })};
}
