// In-memory scheduler only. No automatic retries or restart recovery.
export function createShellQueue({run,maxRunning=4,maxWaiting=16,maxRetained=128,receipts}={}){
 if(typeof run!=='function'||![maxRunning,maxWaiting,maxRetained].every(Number.isSafeInteger)||maxRunning<1||maxWaiting<0||maxRetained<maxRunning+maxWaiting)throw new Error('invalid_queue_config');
 const jobs=new Map(),waiting=[];
 let running=0;
 if(receipts?.unsettled().length)throw new Error('receipt_reconciliation_required');
 const snapshot=j=>({id:j.id,projectKey:j.projectKey,state:j.state,createdAt:j.createdAt,startedAt:j.startedAt??null,finishedAt:j.finishedAt??null,...(j.result===undefined?{}:{result:structuredClone(j.result)})});
 const lookup=(projectKey,id)=>{const j=jobs.get(id);if(!j||j.projectKey!==projectKey)throw new Error('job_not_found');return j;};
 function drain(){
  while(running<maxRunning&&waiting.length){
   const j=waiting.shift();running++;j.controller=new AbortController();j.state='running';j.startedAt=Date.now();
   Promise.resolve().then(()=>{receipts?.update({...snapshot(j),state:'running'});j.runningPersisted=true;if(j.state==='cancelling'){receipts?.update(snapshot(j));return {ok:false,cancelled:true,processGroupAbsent:true};}return run(j.request,{...j.context,signal:j.controller.signal});}).then(result=>{
    j.result=structuredClone(result);
    j.state=result?.processGroupAbsent===true?(result.cancelled?'cancelled':result.ok?'succeeded':'failed'):'inconclusive';
   }).catch(()=>{j.state='inconclusive';}).finally(()=>{
    j.finishedAt=Date.now();
    try{receipts?.update(snapshot(j));}catch{j.state='inconclusive';}
    delete j.request;delete j.context;delete j.controller;
    // Unknown process outcomes retain capacity until operator reconciliation.
    if(j.state!=='inconclusive')running--;
    drain();
   });
  }
 }
 return {
  submit({id,projectKey,request,context}){
   if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(id)||typeof projectKey!=='string'||!projectKey)throw new Error('invalid_job');
   if(jobs.has(id))throw new Error('duplicate_job');
   if(jobs.size>=maxRetained)throw new Error('receipt_capacity_reached');
   if(running>=maxRunning&&waiting.length>=maxWaiting)throw new Error('queue_full');
   const j={id,projectKey,request:structuredClone(request),context,state:'queued',createdAt:Date.now()};
   receipts?.admit(snapshot(j));
   jobs.set(id,j);waiting.push(j);drain();return snapshot(j);
  },
  result(projectKey,id){const j=jobs.get(id);if(j)return snapshot(lookup(projectKey,id));if(receipts)return receipts.result(projectKey,id);throw new Error('job_not_found');},
  cancel(projectKey,id){
   const j=lookup(projectKey,id);
   if(j.state==='queued')return this.cancelQueued(projectKey,id);
   if(j.state==='running'){
    // Admission to the running lane may precede the runner microtask.
    // Abort immediately, then persist cancelling once running is durable.
    j.state='cancelling';j.controller.abort();
    if(j.runningPersisted)receipts?.update(snapshot(j));
    return snapshot(j);
   }
   if(j.state==='cancelling')return snapshot(j);
   throw new Error('job_not_cancellable');
  },
  cancelQueued(projectKey,id){
   const j=lookup(projectKey,id);
   if(j.state!=='queued')throw new Error('job_not_queued');
   const finishedAt=Date.now();receipts?.update({...snapshot(j),state:'cancelled',finishedAt});
   waiting.splice(waiting.indexOf(j),1);j.state='cancelled';j.finishedAt=finishedAt;delete j.request;delete j.context;return snapshot(j);
  },
  // Operator-only integration must archive receipts before pruning.
  // Never prune active or inconclusive jobs, or reuse their IDs.
  pruneSettled({before,archivedIds}){
   if(!Number.isSafeInteger(before)||!Array.isArray(archivedIds)||!archivedIds.every(id=>typeof id==='string'))throw new Error('invalid_prune_request');
   let removed=0;
   for(const id of new Set(archivedIds)){
    const j=jobs.get(id);
    if(j&&receipts?.archived(j.projectKey,id)&&['succeeded','failed','cancelled'].includes(j.state)&&j.finishedAt<before){jobs.delete(id);removed++;}
   }
   return {removed};
  },
  status(){return {runningOrUnsettled:running,waiting:waiting.length,maxRunning,maxWaiting,retained:jobs.size,maxRetained};}
 };
}
