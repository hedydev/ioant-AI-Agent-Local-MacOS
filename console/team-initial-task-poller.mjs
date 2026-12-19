// Read-only with respect to ChatDock. Reconciles local delivery evidence, not task acceptance.
export function createInitialTaskPoller({initial,stores,dispatcher,taskResponse,recordAck,clock=Date.now,intervalMs=10000,onError=()=>{}}){
 const last=new Map();
 return async(p,policy)=>{
  if(policy?.authorized!==true||policy.paused===true||!initial.covered(p))return null;
  const now=clock();
  for(const [id,time] of last)if(now-time>300000)last.delete(id);
  const choices=stores.dispatches.unsettled(p).flatMap(d=>{
   if(!['sending','uncertain','acknowledged'].includes(d.state))return [];
   const task=stores.tasks.get(p,d.task_id);
   if(!task.hierarchicalPlan||task.executionHold!==false)return [];
   const lane=stores.execution.find(p,d.member_id,d.generation,'task:'+d.id);
   return !lane||d.state==='acknowledged'&&!['running','uncertain'].includes(lane.state)?[]:[{d,lane}];
  }).filter(({d})=>!last.has(d.id)||now-last.get(d.id)>=intervalMs)
   .sort((a,b)=>(last.get(a.d.id)??0)-(last.get(b.d.id)??0)||a.d.updated_at-b.d.updated_at);
  const choice=choices[0];
  if(!choice)return null;
  const {d,lane}=choice;last.set(d.id,now);
  try{
   if(d.state!=='acknowledged'){
    const receipt=await initial.inspectAcknowledgment(p,d,stores);
    if(!receipt)return null;
    const verified=await dispatcher.reconcileAcknowledgment(p,d.id,receipt);
    recordAck(p,verified);
   }
   if(['running','uncertain'].includes(lane.state))return await taskResponse.reconcile(p,lane.id,{});
   return null;
  }catch(e){
   if(e.message!=='task_response_completion_unverified')onError({projectKey:p,taskId:d.task_id,error:e});
   return null;
  }
 };
}
