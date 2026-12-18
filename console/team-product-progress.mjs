// Derived from persisted task state; completion is not a deployment receipt.
export function productProgress(request,tasks){
 const planned=request.task_plan?JSON.parse(request.task_plan).length:0;
 const related=tasks.filter(t=>t.productRequestId===request.id&&t.approvedRevision===request.revision);
 const counts={ready:0,assigned:0,running:0,review:0,completed:0,blocked:0,cancelled:0};
 for(const t of related)if(Object.hasOwn(counts,t.state))counts[t.state]++;
 let state=request.state;
 if(state==='approved'){
  if(!planned)state='no_task_plan';
  else if(related.length!==planned)state='activation_pending';
  else if(counts.completed===planned)state='tasks_completed';
  else if(counts.blocked||counts.cancelled)state='attention_required';
  else state='in_progress';
 }
 return {requestId:request.id,revision:request.revision,state,planned,created:related.length,counts,tasks:related.map(t=>({id:t.id,title:t.title,state:t.state,memberId:t.memberId??null,evidenceId:t.evidenceId??null}))};
}
