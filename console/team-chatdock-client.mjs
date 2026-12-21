import {parseOwnerDmAttachments} from './team-owner-dm-attachments.mjs';

// ChatDock discovery is read-only unless an isolated write scope is supplied.
export function createChatDockClient({baseUrl='http://127.0.0.1:38473',token,fetchImpl=globalThis.fetch,timeoutMs=10000,qaWriteScope,enrollmentWriteScopes,planReviewWriteScopes,employeeDialogueWriteScopes,initialTaskWriteScopes,ownerWorkChatWriteScopes,ownerDmAttachmentWriteScopes}={}){
 const base=new URL(baseUrl);
 if(base.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(base.hostname)||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('chatdock_loopback_required');
 if(typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))throw Error('chatdock_provider_token_required');
 if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>60000)throw Error('chatdock_invalid_timeout');
 const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s);
 const qa=qaWriteScope===undefined?null:{
  accountId:qaWriteScope?.accountId,projectId:qaWriteScope?.projectId,
  conversationIds:Array.isArray(qaWriteScope?.conversationIds)?[...qaWriteScope.conversationIds]:[]
 };
 if(qa&&(!base.port||base.port==='38473'||!uuid(qa.accountId)||!/^g-p-[a-f0-9]{32}$/.test(qa.projectId??'')||
     qa.conversationIds.length!==3||new Set(qa.conversationIds).size!==3||!qa.conversationIds.every(uuid)))
  throw Error('chatdock_isolated_qa_write_scope_required');
 const pairs=new Set();
 if(enrollmentWriteScopes!==undefined){
  if(qa||!Array.isArray(enrollmentWriteScopes)||!enrollmentWriteScopes.length||enrollmentWriteScopes.length>20)
   throw Error('chatdock_invalid_enrollment_write_scope');
  for(const p of enrollmentWriteScopes){
   const pair=p?.accountId+'|'+p?.projectId;
   if(!uuid(p?.accountId)||!/^g-p-[a-f0-9]{32}$/.test(p?.projectId??'')||pairs.has(pair))
    throw Error('chatdock_invalid_enrollment_write_scope');
   pairs.add(pair);
  }
 }
 const scoped=(accountId,projectId,requestId,text)=>{
  if(!pairs.has(accountId+'|'+projectId)||!uuid(requestId)||typeof text!=='string'||!text.trim()||text.length>22000)
   throw Error('chatdock_enrollment_scope_mismatch');
 };
 const reviewPairs=new Set();
 if(planReviewWriteScopes!==undefined){
  if(qa||!Array.isArray(planReviewWriteScopes)||!planReviewWriteScopes.length||planReviewWriteScopes.length>20)
   throw Error('chatdock_invalid_plan_review_scope');
  for(const p of planReviewWriteScopes){
   const pair=p?.accountId+'|'+p?.projectId;
   if(!uuid(p?.accountId)||!/^g-p-[a-f0-9]{32}$/.test(p.projectId??'')||reviewPairs.has(pair))
    throw Error('chatdock_invalid_plan_review_scope');
   reviewPairs.add(pair);
  }
 }
 const dialoguePairs=new Set();
 if(employeeDialogueWriteScopes!==undefined){
  if(qa||!Array.isArray(employeeDialogueWriteScopes)||!employeeDialogueWriteScopes.length||employeeDialogueWriteScopes.length>20)
   throw Error('chatdock_invalid_employee_dialogue_scope');
  for(const p of employeeDialogueWriteScopes){
   const key=p?.accountId+'|'+p?.projectId;
   if(!uuid(p?.accountId)||!/^g-p-[a-f0-9]{32}$/.test(p.projectId??'')||dialoguePairs.has(key))
    throw Error('chatdock_invalid_employee_dialogue_scope');
   dialoguePairs.add(key);
  }
 }
 const initialTaskPairs=new Set();
 if(initialTaskWriteScopes!==undefined){
  if(qa||!Array.isArray(initialTaskWriteScopes)||!initialTaskWriteScopes.length||initialTaskWriteScopes.length>20)
   throw Error('chatdock_invalid_initial_task_scope');
  for(const p of initialTaskWriteScopes){
   const key=p?.accountId+'|'+p?.projectId;
   if(!uuid(p?.accountId)||!/^g-p-[a-f0-9]{32}$/.test(p.projectId??'')||initialTaskPairs.has(key))throw Error('chatdock_invalid_initial_task_scope');
   initialTaskPairs.add(key);
  }
 }
 const ownerChatPairs=new Set();
 if(ownerWorkChatWriteScopes!==undefined){
  if(qa||!Array.isArray(ownerWorkChatWriteScopes)||!ownerWorkChatWriteScopes.length||ownerWorkChatWriteScopes.length>20)throw Error('invalid_owner_chat_scope');
  for(const entry of ownerWorkChatWriteScopes){
   const pair=entry?.accountId+'|'+entry?.projectId;
   if(!uuid(entry?.accountId)||!/^g-p-[a-f0-9]{32}$/.test(entry.projectId??'')||ownerChatPairs.has(pair))throw Error('invalid_owner_chat_scope');
   ownerChatPairs.add(pair);
  }
 }
 const attachmentTargets=new Set();
 if(ownerDmAttachmentWriteScopes!==undefined){
  if(qa||!Array.isArray(ownerDmAttachmentWriteScopes)||!ownerDmAttachmentWriteScopes.length||ownerDmAttachmentWriteScopes.length>20)
   throw Error('invalid_owner_dm_attachment_scope');
  for(const {accountId,projectId,conversationId} of ownerDmAttachmentWriteScopes){
   const pair=accountId+'|'+projectId,target=pair+'|'+conversationId;
   if(!ownerChatPairs.has(pair)||!uuid(conversationId)||attachmentTargets.has(target))throw Error('invalid_owner_dm_attachment_scope');
   attachmentTargets.add(target);
  }
 }
 async function read(path,query={},body){
  const url=new URL('/v1/provider/'+path,base);
  for(const [key,value] of Object.entries(query)){if(typeof value!=='string'||!value||value.length>1024)throw Error('chatdock_invalid_query');url.searchParams.set(key,value);}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
   const response=await fetchImpl(url,{method:body===undefined?'GET':'POST',
     headers:{authorization:'Bearer '+token,accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'})},
     body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:controller.signal});
   if(!response.ok)throw Error('chatdock_http_'+response.status);
   const reader=response.body?.getReader();if(!reader)throw Error('chatdock_empty_response');
   let size=0;const chunks=[];
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4*1024*1024){controller.abort();throw Error('chatdock_response_too_large');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
   return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }finally{clearTimeout(timer);}
 }
 const segment=value=>{if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(value))throw Error('chatdock_invalid_identifier');return value;};
 return Object.freeze({
  ...(qa?{postQaMessage:({accountId,projectId,conversationId,requestId,text})=>{
   if(qa.accountId!==accountId||qa.projectId!==projectId||!qa.conversationIds.includes(conversationId)||
      !/^oc-qa-[0-9a-f-]{36}$/.test(requestId??'')||typeof text!=='string'||!text.trim()||text.length>22000)
    throw Error('chatdock_qa_write_scope_mismatch');
   return read('conversations/'+segment(conversationId)+'/messages',{accountId},
    {projectId,requestId,text,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
  }}:{}),
  ...(pairs.size?{
   createEnrollmentConversation:({accountId,projectId,requestId,text})=>{
    scoped(accountId,projectId,requestId,text);
    return read('conversations',{accountId},{accountId,projectId,requestId,text,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
   },
   postEnrollmentMessage:({accountId,projectId,conversationId,requestId,text})=>{
    scoped(accountId,projectId,requestId,text);
    if(!uuid(conversationId))throw Error('chatdock_enrollment_scope_mismatch');
    return read('conversations/'+segment(conversationId)+'/messages',{accountId},{projectId,requestId,text,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
   }
  }:{}),
  ...(reviewPairs.size?{postPlanReviewMessage:({accountId,projectId,conversationId,requestId,text})=>{
   if(!reviewPairs.has(accountId+'|'+projectId)||!uuid(conversationId)||!uuid(requestId)||
      typeof text!=='string'||!text.trim()||text.length>22000)throw Error('chatdock_plan_review_scope_mismatch');
   return read('conversations/'+segment(conversationId)+'/messages',{accountId},
    {projectId,requestId,text,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
  }}:{}),
  ...(dialoguePairs.size?{postEmployeeDialogue:({accountId,projectId,conversationId,requestId,text})=>{
   if(!dialoguePairs.has(accountId+'|'+projectId)||!uuid(conversationId)||!uuid(requestId)||
      typeof text!=='string'||!text.trim()||text.length>22000)throw Error('chatdock_employee_dialogue_scope_mismatch');
   return read('conversations/'+segment(conversationId)+'/messages',{accountId},
    {projectId,requestId,text,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
  }}:{}),
  ...(initialTaskPairs.size?{postInitialTask:({accountId,projectId,conversationId,requestId,text})=>{
   if(!initialTaskPairs.has(accountId+'|'+projectId)||!uuid(conversationId)||!uuid(requestId)||
      typeof text!=='string'||!text.trim()||text.length>22000)throw Error('chatdock_initial_task_scope_mismatch');
   return read('conversations/'+segment(conversationId)+'/messages',{accountId},
    {projectId,requestId,text,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
  }}:{}),
  ...(ownerChatPairs.size?{postOwnerWorkChat:({accountId,projectId,conversationId,requestId,text})=>{
   if(!ownerChatPairs.has(accountId+'|'+projectId)||!uuid(conversationId)||!uuid(requestId)||
    typeof text!=='string'||!text.trim()||text.length>22000)throw Error('owner_chat_scope_mismatch');
   return read('conversations/'+segment(conversationId)+'/messages',{accountId},{projectId,requestId,text,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
  }}:{}),
  ...(attachmentTargets.size?{postOwnerWorkChatAttachments:({accountId,projectId,conversationId,requestId,text,attachments})=>{
   if(!attachmentTargets.has(accountId+'|'+projectId+'|'+conversationId)||!uuid(requestId)||
    typeof text!=='string'||!text.trim()||text.length>22000)throw Error('owner_dm_attachment_scope_mismatch');
   const {wire}=parseOwnerDmAttachments(attachments);
   return read('conversations/'+segment(conversationId)+'/messages',{accountId},
    {projectId,requestId,text,attachments:wire,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
  }}:{}),
  runtime:()=>read('runtime'),
  diagnosticSummary:accountId=>read('diagnostic-summary',{accountId}),
  writeFenceStatus:(accountId,projectId,id)=>read('conversations/'+segment(id)+'/write-fence',{accountId,projectId}),
  conversation:(accountId,id)=>read('conversations/'+segment(id),{accountId}),
  activeJob:(accountId,id)=>read('conversations/'+segment(id)+'/active-job',{accountId}),
  job:(accountId,id)=>read('jobs/'+segment(id),{accountId}),
  jobByRequest:(accountId,requestId)=>read('jobs',{accountId,requestId}),
  catalog:accountId=>read('catalog',{accountId}),
  accounts:()=>read('accounts'),
  projects:accountId=>read('projects',{accountId}),
  projectConversations:(accountId,projectId,cursor)=>read('project-conversations',{accountId,projectId,...(cursor===undefined?{}:{cursor})})
 });
}
