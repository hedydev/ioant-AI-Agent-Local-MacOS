import {inspectProviderJob} from './team-chatdock-verification.mjs';

// Internal pilot: only a read client can be requested. Always reconcile with
// the pinned old node, even if a replacement employee session now exists.
export function createProviderLeaseReconciler({leases,readClientForNode}){
 if(!leases||typeof readClientForNode!=='function')throw Error('provider_lease_reconciler_dependencies');
 const inFlight=new Map();
 async function reconcileOnce(requestId){
  const row=leases.inspect(requestId);
  if(!row)return {state:'not_found',requestId};
  if(row.state==='settled'||row.state==='not_submitted'||row.state==='held')
   return {state:row.state,requestId};
  const scope={...row.scope,requestId,projectId:row.scope.providerProjectId};
  let response;
  try{
   const client=readClientForNode(scope.nodeId);
   if(!client||typeof client.jobByRequest!=='function')return {state:'needs_reconciliation',requestId};
   response=await client.jobByRequest(scope.accountId,requestId);
  }catch{return {state:'needs_reconciliation',requestId};}
  const evidence=inspectProviderJob(response,scope);
  const job=response?.job;
  // Withhold closure on malformed, mismatched, expired, stopped or unknown
  // results. An account/conversation snapshot is not a completion receipt.
  if(!evidence.completed)return {state:evidence.state==='busy'?'in_progress':'needs_reconciliation',requestId};
  const current=leases.inspect(requestId);
  if(current?.state==='settled')return {state:'settled',requestId};
  try{
   const result=leases.settle(requestId,row.leaseId,{
    ...row.scope,requestId,status:job.status,submitted:job.submitted,
    projectVerified:job.projectVerified,completionVerified:job.completionVerified,
    userMessageId:job.userMessageId,assistantMessageId:job.assistantMessageId
   });
   return {state:result.state,requestId};
  }catch{return {state:'needs_reconciliation',requestId};}
 }
 return requestId=>{
  if(typeof requestId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(requestId))throw Error('invalid_provider_request_id');
  let running=inFlight.get(requestId);
  if(!running){running=reconcileOnce(requestId).finally(()=>inFlight.delete(requestId));inFlight.set(requestId,running);}
  return running;
 };
}
