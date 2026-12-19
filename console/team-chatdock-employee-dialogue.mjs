import {inspectProviderActivity,inspectProviderJob,inspectProviderRuntime,verifyChatDockMembership} from './team-chatdock-verification.mjs';
import {continuationPrefix} from './team-continuation-index.mjs';
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const acknowledged=new Set(['submitting','sent','streaming','complete']);
const reportKinds=new Set(['progress','blocker','review_request','handoff']);

export function parseEmployeeDialogueReport(text,messageId){
 if(typeof text!=='string'||text.length>3000)return null;
 const trimmed=text.trim();
 const wrapped=trimmed.match(/^<escape>\s*([\s\S]*?)\s*<\/escape>$/);
 let value;try{value=JSON.parse(wrapped?.[1]??trimmed);}catch{return null;}
 if(!value||Array.isArray(value)||Object.keys(value).length!==3||value.messageId!==messageId||
    !reportKinds.has(value.kind)||typeof value.body!=='string'||!value.body.trim()||value.body.length>1800||value.body.includes('\0'))return null;
 return {type:value.kind,body:value.body.trim()};
}

// A provider acknowledgement can mean "registered for sending", not "submitted" or "completed".
export function createChatDockEmployeeDialogue({client,scopes,verifyTaskResponse,clock=Date.now}){
 const projects=new Map(scopes.map(s=>[s.projectKey,Object.freeze({...s})]));
 if(typeof client?.postEmployeeDialogue!=='function'||!projects.size||projects.size!==scopes.length||
    new Set(scopes.map(s=>s.accountId+'|'+s.projectId)).size!==scopes.length)
  throw Error('chatdock_employee_dialogue_not_configured');
 const verifiedAt=new Map();
 const pin=(p,id,stores)=>{
  const c=projects.get(p);
  if(!c)return null;
  const m=stores.members.get(p,id);
  if(!uuid(m.session_key)||!['idle','working','waiting'].includes(m.state))return null;
  const row=stores.chatRegistry.get(p,m.session_key),pr=stores.chatRegistry.listProjects().find(r=>r.project_key===p);
  const verification=stores.chatRegistry.verification(p,m.session_key);
  if(pr?.provider_project_id!==c.projectId||row?.member_id!==id||row.generation!==m.generation||
     verification?.account_id!==c.accountId||verification.generation!==m.generation)return null;
  return {...c,memberId:id,generation:m.generation,conversationId:m.session_key,name:m.name,role:m.role};
 };
 const same=(a,b)=>!!a&&!!b&&a.projectKey===b.projectKey&&a.memberId===b.memberId&&a.generation===b.generation&&
  a.conversationId===b.conversationId&&a.accountId===b.accountId&&a.projectId===b.projectId;
 const ready=async b=>{
  const r=inspectProviderRuntime(await client.runtime());
  return r.compatible&&r.ready&&r.persistentRequestIds&&r.verifiedCompletion&&r.jobReconciliation&&r.instantSelectionSupported&&
   inspectProviderActivity(await client.activeJob(b.accountId,b.conversationId))==='idle';
 };
 async function membership(b,force=false){
  const key=JSON.stringify([b.accountId,b.projectId,b.conversationId,b.generation]),now=clock(),last=verifiedAt.get(key);
  if(!force&&last!==undefined&&now-last>=0&&now-last<20000)return true;
  const ok=(await verifyChatDockMembership(client,b)).verified===true;
  if(verifiedAt.size>256)verifiedAt.clear();
  if(ok)verifiedAt.set(key,now);else verifiedAt.delete(key);
  return ok;
 }
 const laneScope=(lane,stores)=>{
  if(lane?.kind!=='message'||!uuid(lane.id)||!lane.work_key?.startsWith('msg:'))return null;
  const message=stores.mailbox.get(lane.project,lane.work_key.slice(4));
  if(!message||message.recipient!==lane.member)return null;
  const to=pin(lane.project,message.recipient,stores),from=pin(lane.project,message.sender,stores);
  const round=message.request_key?.startsWith(continuationPrefix)?stores.mailbox.continuationFor(lane.project,message.id):null;
  if(!to||!from||lane.generation!==to.generation||
    (message.request_key?.startsWith(continuationPrefix)&&(!round||round.generation!==to.generation||round.lead_generation!==from.generation)))return null;
  return {to,from,message,round,scope:{...to,requestId:lane.id}};
 };
 function match(job,scope){
  return !!job&&uuid(job.id)&&job.accountId===scope.accountId&&job.projectId===scope.projectId&&
   job.conversationId===scope.conversationId&&job.requestId===scope.requestId;
 }
 const unchanged=(s,stores)=>same(pin(s.to.projectKey,s.to.memberId,stores),s.to)&&same(pin(s.from.projectKey,s.from.memberId,stores),s.from);
 async function lookup(scope){
  try{return await client.jobByRequest(scope.accountId,scope.requestId);}
  catch(e){if(e.message==='chatdock_http_404')return null;throw e;}
 }
 function prompt(s){
  const context={messageId:s.message.id,type:s.message.type,body:s.message.body};
  let text='来自：'+s.from.name+'（'+s.from.role+'）\n收件人：'+s.to.name+'（'+s.to.role+'）\n'
   +'OpenClaw 员工通信。仅针对既有任务和获准范围回答。不要改变审批、权限、人员绑定或发布。\n'+JSON.stringify(context);
  if(s.round)text+='\n请按实际情况给结构化回报，只回 JSON：{"messageId":"'+s.message.id+
   '","kind":"progress","body":"简短回报"}。kind 只能是 progress、blocker、review_request 或 handoff。未做过的事不能说做过。';
  if(text.length>22000)throw Error('chatdock_employee_dialogue_too_large');
  return text;
 }
 return {
  async resolveMessageRecipient(p,id,stores){
   try{
    const b=pin(p,id,stores);
    if(!b||!await membership(b)||!await ready(b)||!same(pin(p,id,stores),b))return null;
    return {id,verified:true,projectKey:p,generation:b.generation,sessionKey:b.conversationId,responseIdle:true};
   }catch{return null;}
  },
  async sendEmployeeMessage({projectKey,memberId,generation,message,deliveryKey},stores){
   const lane=stores.execution.get(projectKey,deliveryKey),s=laneScope(lane,stores);
   if(lane?.state!=='running'||!s||s.to.memberId!==memberId||s.to.generation!==generation||s.message.id!==message?.id)
    throw Error('chatdock_employee_dialogue_lane_mismatch');
   const prior=(await lookup(s.scope))?.job;
   if(prior){
    if(!match(prior,s.scope)||!unchanged(s,stores))throw Error('chatdock_employee_dialogue_request_conflict');
    return {jobId:prior.id};
   }
   if(!await membership(s.to)||!await ready(s.to)||!unchanged(s,stores))throw Error('chatdock_employee_dialogue_binding_changed');
   const result=await client.postEmployeeDialogue({...s.scope,text:prompt(s)});
   if(!match(result?.job,s.scope))throw Error('chatdock_employee_dialogue_ack_unverified');
   return {jobId:result.job.id};
  },
  async verifyMessageDelivery(lane,receipt,stores){
   const s=laneScope(lane,stores);
   if(!s)return false;
   const job=(await lookup(s.scope))?.job;
   return match(job,s.scope)&&receipt?.jobId===job.id&&acknowledged.has(job.status)&&unchanged(s,stores);
  },
  async verifyResponseCompletion(lane,receipt,stores){
   if(lane?.kind!=='message')return typeof verifyTaskResponse==='function'&&await verifyTaskResponse(lane,receipt,stores)===true;
   const s=laneScope(lane,stores);
   if(!s)return false;
   const result=await lookup(s.scope);
   if(receipt?.jobId&&receipt.jobId!==result?.job?.id)return false;
   if(!inspectProviderJob(result,s.scope).completed||!await membership(s.to)||!unchanged(s,stores))return false;
   if(s.round){
    const parsed=parseEmployeeDialogueReport(result.job.assistantText,s.message.id);
    if(parsed)stores.mailbox.recordVerifiedProviderRound(lane.project,{messageId:s.message.id,memberId:s.to.memberId,
     generation:s.to.generation,sessionKey:s.to.conversationId,laneId:lane.id,...parsed});
   }
   return true;
  },
  shouldPollMessage(lane){return lane?.kind==='message'&&projects.has(lane.project);}
 };
}
