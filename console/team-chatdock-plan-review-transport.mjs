import {inspectProviderActivity,inspectProviderJob,inspectProviderRuntime,verifyChatDockMembership} from './team-chatdock-verification.mjs';

const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);

export function createChatDockPlanReviewTransport({client,scopes}){
 const configured=new Map(scopes.map(s=>[s.projectKey,Object.freeze({...s})]));
 if(typeof client?.postPlanReviewMessage!=='function'||configured.size!==scopes.length||
    new Set(scopes.map(s=>s.accountId+'|'+s.projectId)).size!==scopes.length)
  throw Error('plan_review_provider_not_configured');
 const pin=(s,{members,chatRegistry})=>{
  const c=configured.get(s.projectKey);
  if(!c||!uuid(s.sessionKey))return null;
  const m=members.get(s.projectKey,s.memberId);
  const row=chatRegistry.get(s.projectKey,s.sessionKey), v=chatRegistry.verification(s.projectKey,s.sessionKey);
  const project=chatRegistry.listProjects().find(p=>p.project_key===s.projectKey);
  if(m.session_key!==s.sessionKey||m.generation!==s.generation||row?.member_id!==s.memberId||
     row.generation!==s.generation||v?.account_id!==c.accountId||v.generation!==s.generation||
     project?.provider_project_id!==c.projectId)return null;
  return c;
 };
 const at=(c,s)=>({...c,conversationId:s.sessionKey});
 async function ready(s,stores){
  const c=pin(s,stores);
  if(!c)return false;
  const r=inspectProviderRuntime(await client.runtime());
  if(!r.ready||!r.compatible||!r.instantSelectionSupported||!r.persistentRequestIds||!r.verifiedCompletion||!r.jobReconciliation)return false;
  if(!(await verifyChatDockMembership(client,at(c,s))).verified)return false;
  return inspectProviderActivity(await client.activeJob(c.accountId,s.sessionKey))==='idle'&&pin(s,stores)===c;
 }
 return {
  ready:async(s,stores)=>{try{return await ready(s,stores);}catch{return false;}},
  async send(s,stores){
   const c=pin(s,stores);
   if(!c||!uuid(s.operationId)||!await ready(s,stores)||pin(s,stores)!==c)throw Error('plan_review_provider_send_denied');
   return client.postPlanReviewMessage({...at(c,s),requestId:s.operationId,text:s.text});
  },
  async inspect(s,stores){
   const c=pin(s,stores);
   if(!c||!uuid(s.operationId)||!(await verifyChatDockMembership(client,at(c,s))).verified)return null;
   let data;
   try{data=await client.jobByRequest(c.accountId,s.operationId);}catch(e){if(e.message==='chatdock_http_404')return null;throw e;}
   if(!inspectProviderJob(data,{...at(c,s),requestId:s.operationId}).completed||pin(s,stores)!==c)return null;
   return {projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionKey:s.sessionKey,
    operationId:s.operationId,verified:true,reply:data.job.assistantText};
  }
 };
}
