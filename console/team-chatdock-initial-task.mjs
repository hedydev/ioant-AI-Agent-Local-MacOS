import {taskMethod} from './team-role-methods.mjs';
import {inspectProviderActivity,inspectProviderJob,inspectProviderRuntime,verifyChatDockMembership} from './team-chatdock-verification.mjs';

const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
export const initialTaskProviderKey='chatdock-authorized-initial-task';
const quiet={authorized:false,supported:false,unattendedDispatch:false};

export function createChatDockInitialTask({client,scopes}){
 const projects=new Map(scopes.map(s=>[s.projectKey,Object.freeze({...s})]));
 if(typeof client?.postInitialTask!=='function'||!projects.size||projects.size!==scopes.length||
    new Set(scopes.map(s=>s.accountId+'|'+s.projectId)).size!==scopes.length)throw Error('chatdock_initial_task_not_configured');
 const covered=p=>projects.has(p);
 const allowed=async(p,policy)=>{
  const rule=await policy(p);
  return rule?.authorized===true&&rule.paused!==true&&rule.allowHierarchicalPlanExecution===true&&rule.allowInitialTaskDelivery===true;
 };
 function binding(scope,stores){
  const {projectKey:p,memberId:id,generation}=scope,c=projects.get(p);
  if(!c)return null;
  const m=stores.members.get(p,id);
  if(m.generation!==generation||!uuid(m.session_key)||!['idle','working'].includes(m.state))return null;
  const row=stores.chatRegistry.get(p,m.session_key),v=stores.chatRegistry.verification(p,m.session_key);
  const map=stores.chatRegistry.listProjects().find(r=>r.project_key===p);
  if(map?.provider_project_id!==c.projectId||row?.member_id!==id||row.generation!==generation||
     v?.account_id!==c.accountId||v.generation!==generation)return null;
  return {...c,memberId:id,generation,conversationId:m.session_key,member:m};
 }
 const exact=b=>({accountId:b.accountId,projectId:b.projectId,conversationId:b.conversationId});
 const unchanged=(b,stores)=>binding(b,stores)?.conversationId===b.conversationId;
 function dispatchScope(s,stores){
  if(!uuid(s.dispatchId))return null;
  const b=binding(s,stores),d=stores.dispatches.get(s.projectKey,s.dispatchId);
  if(!b||d.task_id!==s.taskId||d.member_id!==s.memberId||d.generation!==s.generation||d.task_revision!==s.taskRevision||
     b.member.task_id!==s.taskId||b.member.dispatch_id!==d.id||b.member.state!=='working')return null;
  const t=stores.tasks.get(s.projectKey,s.taskId);
  const w=stores.workspaces.list(s.projectKey).find(r=>r.dispatch_id===d.id);
  const h=t.hierarchicalPlan;
  if(t.executionHold!==false||!h||h.memberId!==s.memberId||h.generation!==s.generation||
     t.memberId!==s.memberId||t.requiredRole!==b.member.role||t.revision<d.task_revision+1||
     !w||w.task_id!==t.id||w.member_id!==s.memberId||w.generation!==s.generation||w.state!=='active')return null;
  return {b,d,t,scope:{...exact(b),requestId:d.id}};
 }
 async function lookup(scope){
  try{return await client.jobByRequest(scope.accountId,scope.requestId);}
  catch(e){if(e.message==='chatdock_http_404')return null;throw e;}
 }
 const matches=(j,s)=>!!j&&uuid(j.id)&&j.accountId===s.accountId&&j.projectId===s.projectId&&j.conversationId===s.conversationId&&j.requestId===s.requestId;
 const submitted=(j,s)=>matches(j,s)&&j.projectVerified===true&&j.submitted===true&&
  typeof j.userMessageId==='string'&&!!j.userMessageId&&['sent','streaming','complete'].includes(j.status);
 async function ready(b){
  const state=inspectProviderRuntime(await client.runtime());
  return state.compatible&&state.ready&&state.persistentRequestIds&&state.verifiedCompletion&&state.jobReconciliation&&state.instantSelectionSupported&&
   (await verifyChatDockMembership(client,b)).verified===true&&inspectProviderActivity(await client.activeJob(b.accountId,b.conversationId))==='idle';
 }
 function format(s,stores){
  const payload={taskId:s.t.id,title:s.t.title,requirements:s.t.requirements,acceptance:s.t.acceptance,role:s.b.member.role};
  const method=taskMethod(payload.role,payload,stores.projectTypes?.typeOf(s.b.projectKey));
  const text='OpenClaw：这是项目负责人已放行的任务，收件人 '+s.b.member.name+'（'+s.b.member.role+'）。'
   +'不要扩大任务范围、变更审批或发布。此会话不凭这条消息取得文件、终端、Git 或其他工具权限。'
   +'先确认理解并说明第一小步；若没有可用权限，请直说阻塞。不要声称完成未做的工作。\n'+JSON.stringify(payload);
  if(text.length>22000)throw Error('chatdock_initial_task_too_large');
  if(!method)return text;
  const hint='岗位建议（仅限已授权范围）：'+method.instruction+'\n';
  return hint.length+text.length<=22000?hint+text:text;
 }
 const receipt=(s,j)=>({deliveryKey:s.d.id,sessionId:s.b.conversationId,generation:s.b.generation,jobId:j.id});
 const fromDispatch=(p,d)=>({projectKey:p,dispatchId:d.id,taskId:d.task_id,memberId:d.member_id,generation:d.generation,taskRevision:d.task_revision});
 return {
  covered,
  async resolve(scope,stores){
   const b=binding(scope,stores);
   if(!b)return null;
   const t=stores.tasks.get(scope.projectKey,scope.taskId);
   if(!t.hierarchicalPlan||t.hierarchicalPlan.memberId!==scope.memberId||t.hierarchicalPlan.generation!==scope.generation||t.executionHold!==false)return null;
   return {verified:true,projectKey:b.projectKey,memberId:b.memberId,generation:b.generation,sessionId:b.conversationId,provider:initialTaskProviderKey};
  },
  provider(stores,policy){
   return {
    async capabilities(s){
     if(!await allowed(s.projectKey,policy))return quiet;
     const b=binding(s,stores);
     if(!b||b.conversationId!==s.sessionId||!await ready(b)||!unchanged(b,stores))return quiet;
     return {authorized:true,supported:true,unattendedDispatch:true};
    },
    async send({scope,session,deliveryKey}){
     if(!await allowed(scope.projectKey,policy)||deliveryKey!==scope.dispatchId)throw Error('chatdock_initial_task_disabled');
     const s=dispatchScope(scope,stores);
     if(!s||s.d.state!=='sending'||s.t.state!=='assigned'||s.b.conversationId!==session.sessionId)throw Error('chatdock_initial_task_lease_mismatch');
     const lane=stores.execution.find(scope.projectKey,scope.memberId,scope.generation,'task:'+scope.dispatchId);
     if(lane?.kind!=='task'||lane.state!=='running')throw Error('chatdock_initial_task_lane_required');
     const existing=(await lookup(s.scope))?.job;
     if(existing){
      if(!matches(existing,s.scope)||!unchanged(s.b,stores))throw Error('chatdock_initial_task_job_conflict');
      return receipt(s,existing);
     }
     if(!await ready(s.b)||!await allowed(scope.projectKey,policy)||!unchanged(s.b,stores)||
        dispatchScope(scope,stores)?.d.state!=='sending')throw Error('chatdock_initial_task_binding_changed');
     const {job}=await client.postInitialTask({...s.scope,text:format(s,stores)});
     if(!matches(job,s.scope))throw Error('chatdock_initial_task_ack_unverified');
     return receipt(s,job);
    },
    async verifyReceipt({session,scope,receipt:r}){
     const s=dispatchScope(scope,stores);
     if(!s||s.b.conversationId!==session.sessionId||r?.deliveryKey!==scope.dispatchId||r.generation!==scope.generation||
        r.sessionId!==session.sessionId)return false;
     const job=(await lookup(s.scope))?.job;
     return submitted(job,s.scope)&&r.jobId===job.id&&unchanged(s.b,stores);
    }
   };
  },
  async inspectAcknowledgment(p,d,stores){
   if(!covered(p)||!['sending','uncertain'].includes(d?.state))return null;
   const s=dispatchScope(fromDispatch(p,d),stores);
   if(!s)return null;
   const job=(await lookup(s.scope))?.job;
   return submitted(job,s.scope)&&unchanged(s.b,stores)?receipt(s,job):null;
  },
  async verifyResponse(lane,r,stores){
   if(lane?.kind!=='task'||!lane.work_key?.startsWith('task:')||!covered(lane.project))return false;
   const d=stores.dispatches.get(lane.project,lane.work_key.slice(5));
   if(d.member_id!==lane.member||d.generation!==lane.generation)return false;
   const s=dispatchScope(fromDispatch(lane.project,d),stores);
   if(!s)return false;
   const data=await lookup(s.scope);
   return (!r?.jobId||r.jobId===data?.job?.id)&&inspectProviderJob(data,s.scope).completed&&unchanged(s.b,stores);
  }
 };
}
