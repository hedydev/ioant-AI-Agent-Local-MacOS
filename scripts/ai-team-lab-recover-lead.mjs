import {closeSync,fsyncSync,openSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {inspectProviderJob} from '../console/team-chatdock-verification.mjs';

export const originalLeadRequestId='f646fdd5-9ad0-417c-bdd7-d6d585dec076';
export const retryLeadRequestId='b76bdcf7-36e7-45c3-ac13-5416ed84a369';
const leadChat='6b260fb6-0620-83ec-874e-37112b7503e9';
const leadProject='g-p-6b260dd29e9c8191a13dafca05703fcf';

export function verifiedLeadNoSubmit({job}={},scope){
 return scope.projectId===leadProject&&scope.conversationId===leadChat&&
  job?.requestId===originalLeadRequestId&&job.accountId===scope.accountId&&job.projectId===scope.projectId&&
  job.conversationId===scope.conversationId&&typeof job.id==='string'&&!!job.id&&
  job.status==='error'&&job.errorCode==='COMPOSER_TEXT_MISMATCH'&&job.submissionAttempted===false&&job.submitted===false&&
  job.completionVerified===false&&!job.userMessageId&&!job.assistantMessageId;
}

function claim(dir){
 const path=join(dir,'onboard-established-lead-retry.claim');
 let fd;
 try{fd=openSync(path,'wx',0o600);}catch(error){if(error.code==='EEXIST')return false;throw error;}
 try{writeFileSync(fd,retryLeadRequestId+'\n','utf8');fsyncSync(fd);}finally{closeSync(fd);}
 return true;
}

export function scopedLeadRecovery({identity,client,claimRetry=()=>claim(identity.data),report=()=>{}}){
 const lead=identity.employees.find(e=>e.actor==='C');
 if(lead?.id!=='lab-lead'||lead.generation!==1||lead.conversationId!==leadChat||identity.providerProjectId!==leadProject)
  throw Error('LAB_LEAD_RECOVERY_SCOPE_UNVERIFIED');
 const scope={accountId:identity.accountId,projectId:identity.providerProjectId,conversationId:lead.conversationId};
 async function existingRetry(){
  try{return await client.jobByRequest(scope.accountId,retryLeadRequestId);}
  catch(e){if(e.message==='chatdock_http_404')return null;throw e;}
 }
 const wrapped=Object.freeze({...client,
   postEnrollmentMessage(input){
   if(input.accountId!==scope.accountId||input.projectId!==scope.projectId||input.conversationId!==scope.conversationId||
      input.requestId!==originalLeadRequestId)throw Error('LAB_LEAD_RECOVERY_POST_DENIED');
   return client.postEnrollmentMessage({...input,requestId:retryLeadRequestId});
  }
 });
 return {lead,client:wrapped,async readRetryState(){
  const saved=await existingRetry();
  const status=saved?.job?.status;
  return ['submitting','sent','streaming','complete'].includes(status)?'pending':'not_pending';
 },async receiptRequestId(s,config){
  if(s.operationId!==originalLeadRequestId||s.memberId!==lead.id||s.sessionKey!==leadChat||config.accountId!==scope.accountId)return s.operationId;
  if(!verifiedLeadNoSubmit(await client.jobByRequest(scope.accountId,originalLeadRequestId),scope))return s.operationId;
  const saved=await existingRetry();
  if(!inspectProviderJob(saved,{...scope,requestId:retryLeadRequestId}).completed)return s.operationId;
  return retryLeadRequestId;
 },async recover(s,send){
  if(s.memberId!==lead.id||s.sessionKey!==leadChat||s.generation!==1||s.operationId!==originalLeadRequestId)
   throw Error('LAB_LEAD_RECOVERY_OPERATION_UNVERIFIED');
  if(!verifiedLeadNoSubmit(await client.jobByRequest(scope.accountId,originalLeadRequestId),scope)){
   report('original_no_submit_unverified');return false;
  }
  const prior=await existingRetry();
  if(prior){report('retry_already_recorded');return false;}
  // A durable claim is written before the first POST. Unknown outcomes never replay.
  if(!claimRetry()){report('retry_claim_already_exists');return false;}
  report('retry_claimed');
  await send();
  return true;
 }};
}
