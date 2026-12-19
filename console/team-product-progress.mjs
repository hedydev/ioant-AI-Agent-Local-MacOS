// Derived from persisted task state; completion is not a deployment receipt.
export function productProgress(request,tasks){
 const flatPlanned=request.task_plan?JSON.parse(request.task_plan).length:0;
 const related=tasks.filter(t=>t.productRequestId===request.id&&t.approvedRevision===request.revision);
 const h=related[0]?.hierarchicalPlan;
 const validHierarchical=!!h&&Number.isSafeInteger(h.size)&&h.size>0&&related.length===h.size&&
  related.every(t=>t.hierarchicalPlan?.version===h.version&&t.hierarchicalPlan.size===h.size)&&
  new Set(related.map(t=>t.hierarchicalPlan.nodeId)).size===h.size;
 const planned=flatPlanned||(validHierarchical?h.size:0);
 const counts={ready:0,assigned:0,running:0,review:0,completed:0,blocked:0,cancelled:0};
 for(const t of related)if(Object.hasOwn(counts,t.state))counts[t.state]++;
 let state=request.state;
 if(state==='approved'){
  if(!flatPlanned&&related.length&&!validHierarchical)state='attention_required';
  else if(!planned)state='no_task_plan';
  else if(related.length!==planned)state='activation_pending';
  else if(related.some(t=>t.executionHold===true))state='execution_on_hold';
  else if(counts.completed===planned)state='tasks_completed';
  else if(counts.blocked||counts.cancelled)state='attention_required';
  else if(validHierarchical&&counts.ready===planned)state='awaiting_dispatch';
  else state='in_progress';
 }
 return {requestId:request.id,revision:request.revision,state,planned,created:related.length,counts,tasks:related.map(t=>({id:t.id,title:t.title,state:t.state,memberId:t.memberId??null,evidenceId:t.evidenceId??null}))};
}
