import {inspectProviderCreation,verifyChatDockMembership} from './team-chatdock-verification.mjs';

export function verifiedCreationNotSubmitted(data,row){
 const j=data?.job;
 return j?.accountId===row.account_id&&j?.projectId===row.project_id&&j?.requestId===row.request_id&&j?.status==='error'&&
  ['MODEL_FAMILY_UNAVAILABLE','MODEL_MODE_UNAVAILABLE'].includes(j.errorCode)&&j.submissionAttempted===false&&j.submitted===false&&
  !j.conversationId&&!j.userMessageId&&!j.assistantMessageId&&typeof j.id==='string'&&!!j.id&&(!row.job_id||row.job_id===j.id);
}
// Read-only provider reconciliation. Never submits, binds or grants authority.
export function createTeamCreationRecovery({store,client,authorizeScope=async()=>true}={}){
 if(!store||typeof client?.jobByRequest!=='function')throw Error('creation_recovery_dependencies_required');
 return async function recover(projectKey,requestId){
  const row=store.get(projectKey,requestId);
  if(await authorizeScope(projectKey,row)!==true)throw Error('creation_scope_not_authorized');
  if(!['submitting','uncertain','acknowledged'].includes(row.state))return row;
  const scope={accountId:row.account_id,projectId:row.project_id,requestId:row.request_id};
  let response;
  try{response=await client.jobByRequest(scope.accountId,scope.requestId);}
  catch(error){
   if(error?.message!=='chatdock_http_404')throw error;
   if(await authorizeScope(projectKey,row)!==true)throw Error('creation_scope_not_authorized');
   const live=store.get(projectKey,requestId);
   if(live.state!==row.state||live.job_id!==row.job_id)throw Error('stale_creation');
   return store.observeReceipt(projectKey,requestId,{expectedState:row.state,reason:'receipt_not_observed'});
  }
  const exact=response?.job?.accountId===scope.accountId&&response?.job?.projectId===scope.projectId&&response?.job?.requestId===scope.requestId&&(!row.job_id||response?.job?.id===row.job_id);
  if(exact&&row.reconciliationReason&&await authorizeScope(projectKey,row)===true)store.observeReceipt(projectKey,requestId,{expectedState:row.state,reason:null});
  const evidence=inspectProviderCreation(response,scope),model=response?.job?.model;
  if(!evidence.completed){
   if(['submitting','uncertain'].includes(row.state)&&verifiedCreationNotSubmitted(response,row)&&await authorizeScope(projectKey,row)===true)
    return store.transition(projectKey,row.request_id,{expectedState:row.state,state:'not_submitted',jobId:response.job.id,verified:true});
   return store.get(projectKey,requestId);
  }
  if(row.job_id&&row.job_id!==evidence.jobId)throw Error('creation_job_conflict');
  if(model!==undefined&&(model.requestedMode!=='instant'||model.selectedMode!=='instant'||model.verified!==true))return row;
  const membership=await verifyChatDockMembership(client,{...scope,conversationId:evidence.conversationId});
  if(!membership.verified)return row;
  if(await authorizeScope(projectKey,row)!==true)throw Error('creation_scope_not_authorized');
  let current=store.get(projectKey,requestId);
  if(current.state!==row.state||current.job_id!==row.job_id)throw Error('stale_creation');
  if(current.state==='submitting')current=store.transition(projectKey,requestId,{expectedState:'submitting',state:'acknowledged',jobId:evidence.jobId,verified:true});
  return store.transition(projectKey,requestId,{expectedState:current.state,state:'complete',jobId:evidence.jobId,conversationId:evidence.conversationId,model,verified:true});
 };
}
