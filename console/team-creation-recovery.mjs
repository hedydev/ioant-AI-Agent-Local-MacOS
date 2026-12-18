import {inspectProviderCreation,verifyChatDockMembership} from './team-chatdock-verification.mjs';

// Read-only provider reconciliation. Never submits, binds or grants authority.
export function createTeamCreationRecovery({store,client}={}){
 if(!store||typeof client?.jobByRequest!=='function')throw Error('creation_recovery_dependencies_required');
 return async function recover(projectKey,requestId){
  const row=store.get(projectKey,requestId);
  if(!['submitting','uncertain','acknowledged'].includes(row.state))return row;
  const scope={accountId:row.account_id,projectId:row.project_id,requestId:row.request_id};
  const response=await client.jobByRequest(scope.accountId,scope.requestId);
  const evidence=inspectProviderCreation(response,scope);
  if(!evidence.completed)return row;
  if(row.job_id&&row.job_id!==evidence.jobId)throw Error('creation_job_conflict');
  const membership=await verifyChatDockMembership(client,{...scope,conversationId:evidence.conversationId});
  if(!membership.verified)return row;
  let current=store.get(projectKey,requestId);
  if(current.state!==row.state||current.job_id!==row.job_id)throw Error('stale_creation');
  if(current.state==='submitting')current=store.transition(projectKey,requestId,{expectedState:'submitting',state:'acknowledged',jobId:evidence.jobId,verified:true});
  return store.transition(projectKey,requestId,{expectedState:current.state,state:'complete',jobId:evidence.jobId,conversationId:evidence.conversationId,verified:true});
 };
}
