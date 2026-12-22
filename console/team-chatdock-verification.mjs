// Provider v1.1: discovery and evidence only. No submission or browser control.
export function inspectProviderRuntime(r){
 const c=r?.capabilities??{};
 return {compatible:r?.protocolVersion===13&&r?.providerApiVersion==='1.1',ready:r?.ready===true,instantSelectionSupported:c.modelModeSelection===true&&Array.isArray(c.modelModes)&&c.modelModes.includes('instant'),verifiedCompletion:c.verifiedCompletion===true,persistentRequestIds:c.persistentRequestIds===true,jobReconciliation:c.jobReconciliation===true,unknownGenerationState:c.unknownGenerationState===true,maximumActiveJobsPerProfile:c.maximumActiveJobsPerProfile===1?1:null};
}
export function inspectProviderJob(response,scope){
 const j=response?.job;
 if(!scope||![scope.accountId,scope.requestId,scope.conversationId,scope.projectId].every(v=>typeof v==='string'&&v.trim().length>0))return {state:'unverified',completed:false};
 if(!j||j.accountId!==scope.accountId||j.requestId!==scope.requestId||j.conversationId!==scope.conversationId||j.projectId!==scope.projectId||j.projectVerified!==true||typeof j.id!=='string'||!j.id)return {state:'unverified',completed:false};
 const complete=j.status==='complete'&&j.completionVerified===true&&j.submitted===true&&typeof j.userMessageId==='string'&&!!j.userMessageId&&typeof j.assistantMessageId==='string'&&!!j.assistantMessageId&&j.userMessageId!==j.assistantMessageId;
 return {state:complete?'complete':j.status==='uncertain'?'uncertain':['submitting','sent','streaming'].includes(j.status)?'busy':'unverified',completed:complete,jobId:j.id};
}
// Picker verification is not proof of the underlying execution model.
export function inspectProviderModel(response,scope){
 const evidence=inspectProviderJob(response,scope);
 const model=response?.job?.model;
 if(!evidence.completed)return {state:'unknown',pickerVerified:false,actualModelSlug:null};
 const pickerVerified=model?.requestedMode==='instant'&&model?.selectedMode==='instant'&&model?.verified===true;
 return {state:pickerVerified?'instant_picker_verified':'unverified',pickerVerified,actualModelSlug:typeof model?.actualModelSlug==='string'&&model.actualModelSlug?model.actualModelSlug.slice(0,128):null};
}
export function inspectProviderActivity(response){
 if(response?.uncertainJob||response?.runtime?.known!==true)return 'unknown';
 if(response.job&&['submitting','sent','streaming'].includes(response.job.status))return 'busy';
 if(response.job&&response.job.status==='uncertain')return 'unknown';
 return ['busy','idle'].includes(response.runtime.state)?response.runtime.state:'unknown';
}
export async function verifyChatDockMemberships(client,{accountId,projectId,conversationIds},maxPages=20){
 if(![accountId,projectId].every(v=>typeof v==='string'&&v.length>0)||!Array.isArray(conversationIds)||
    !conversationIds.length||conversationIds.length>20||!conversationIds.every(v=>typeof v==='string'&&v.length>0)||
    new Set(conversationIds).size!==conversationIds.length||!Number.isInteger(maxPages)||maxPages<1||maxPages>100)throw Error('invalid_chatdock_scope');
 const requested=[...conversationIds],missing=new Set(requested);
 const runtime=inspectProviderRuntime(await client.runtime());
 if(!runtime.compatible||!runtime.ready)return {verified:false,reason:'provider_not_ready'};
 const accounts=await client.accounts();
 const a=accounts.accounts?.find(a=>a.id===accountId&&a.profileId===accountId);
 if(a?.authorized!==true||a.state!=='ready')return {verified:false,reason:'profile_not_ready'};
 const projects=await client.projects(accountId);
 if(!projects.projects?.some(p=>p.id===projectId))return {verified:false,reason:'project_not_found'};
 let cursor='0';const visited=new Set();
 for(let i=0;i<maxPages;i++){
  if(visited.has(cursor))return {verified:false,reason:'cursor_cycle'};
  visited.add(cursor);
  const page=await client.projectConversations(accountId,projectId,cursor);
  if(page.projectId!==projectId||!Array.isArray(page.conversations))return {verified:false,reason:'invalid_project_page'};
  for(const scoped of page.conversations)if(scoped?.projectId===projectId)missing.delete(scoped.id);
  if(!missing.size)return {verified:true,accountId,projectId,conversationIds:requested};
  if(page.cursor===null)return {verified:false,reason:'conversation_not_found'};
  if(typeof page.cursor!=='string'||!page.cursor)return {verified:false,reason:'invalid_cursor'};
  cursor=page.cursor;
 }
 return {verified:false,reason:'page_limit'};
}
export async function verifyChatDockMembership(client,{accountId,projectId,conversationId},maxPages=20){
 const result=await verifyChatDockMemberships(client,{accountId,projectId,conversationIds:[conversationId]},maxPages);
 return result.verified?{verified:true,accountId,projectId,conversationId}:result;
}

// Creation evidence must establish the new identity before normal job verification.
// Never bind an employee from a create acknowledgement alone.
export function inspectProviderCreation(response,scope){
 const j=response?.job;
 const unknown={state:'unverified',completed:false,conversationId:null};
 if(!scope||![scope.accountId,scope.projectId,scope.requestId].every(v=>typeof v==='string'&&v.trim()))return unknown;
 if(!j||j.accountId!==scope.accountId||j.projectId!==scope.projectId||j.requestId!==scope.requestId)return unknown;
 if(j.status==='uncertain')return {...unknown,state:'uncertain'};
 if(typeof j.conversationId!=='string'||!j.conversationId.trim())return {...unknown,state:['submitting','sent','streaming'].includes(j.status)?'busy':'unverified'};
 const result=inspectProviderJob(response,{...scope,conversationId:j.conversationId});
 return {...result,conversationId:result.completed?j.conversationId:null};
}

// Reads only a previously verified creation receipt. A historical picker selection is not live model state.
export function boundEmployeeModelEvidence(projectKey,member,receipt){
 if(!member?.session_key||member.state==='retired')return null;
 const scoped=receipt?.project_key===projectKey&&receipt.member_id===member.id&&receipt.generation===member.generation&&
  receipt.conversation_id===member.session_key&&receipt.state==='complete'&&receipt.verifiedInstant===true;
 const observedAt=scoped&&Number.isSafeInteger(receipt.updated_at)&&receipt.updated_at>0?receipt.updated_at:null;
 const actualModel=scoped&&/^[a-z0-9_.-]{1,70}$/i.test(receipt.actualModel??'')?receipt.actualModel:null;
 return {requestedMode:'instant',currentMode:'unknown',lastVerifiedMode:scoped?'instant':null,source:scoped?'creation':null,observedAt,actualModel};
}
