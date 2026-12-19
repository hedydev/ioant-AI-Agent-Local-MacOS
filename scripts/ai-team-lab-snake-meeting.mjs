import {closeSync,fsyncSync,openSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openTeamService} from '../console/team-service.mjs';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {createChatDockPlanReviewTransport} from '../console/team-chatdock-plan-review-transport.mjs';
import {labKey,readLocalLabReadiness} from './ai-team-lab-mac-preflight.mjs';
import {createLabProjectProofWindow} from './ai-team-lab-project-proof-window.mjs';
import {runSnakePlanMeeting,unwrapMeetingJSON} from './ai-team-lab-snake-meeting-flow.mjs';

const requestBody='AI-Team-Lab 方案会验收，不授权开发执行。需求：做一个好玩的网页版贪吃蛇，不登录、不用后端。第一版含移动、吃食成长、碰撞、计分、暂停、重开，并适配键盘和手机触控。请让 Dev A 和 Dev B 分别负责游戏规则和界面输入等不同模块，并明确接口、依赖和集成验收。当前没有独立测试或运维岗位，请如实说明后续需要确认的分工，不得编造员工，不得部署。';
const rehearsalProposal='产品负责人授权的是方案会演练，不是开发执行、招聘或发布；只拟定第一版架构、模块分工、接口、依赖和验收标准。';
const meetingKey='qa-snake-planning-20261220-v1';
function reserve(dir,actor,requestId){
 const f=join(dir,meetingKey+'-'+actor+'.claim');
 let fd;try{fd=openSync(f,'wx',0o600);}catch(e){if(e.code==='EEXIST')return false;throw e;}
 try{writeFileSync(fd,requestId+'\n','utf8');fsyncSync(fd);}finally{closeSync(fd);}return true;
}
export async function runBoundSnakeMeeting({identity,client,selectChat,authorizePost,reviewsOnly=false,onProgress=()=>{},markAttempt=()=>{}}){
 const exact=readLocalLabReadiness(identity);
 if(identity.employees.length!==3||exact.registryVerified.length!==3||exact.onboardingCurrent.length!==3||
    identity.providerProjectId!=='g-p-6b260dd29e9c8191a13dafca05703fcf')throw Error('LAB_MEETING_ROSTER_NOT_READY');
 const employees=new Map(identity.employees.map(x=>[x.id,x]));
 const ids=Object.fromEntries(identity.employees.map(e=>[e.actor,e.id]));
 const accountId=identity.accountId,projectId=identity.providerProjectId;
 const proof=createLabProjectProofWindow(client,{accountId,projectId,conversationIds:identity.employees.map(e=>e.conversationId)});
 let sending=null;
 const modeClient=Object.freeze({...proof.client,
  postPlanReviewMessage(input){
   if(!sending||reviewsOnly&&sending.actor==='C'||input.accountId!==accountId||input.projectId!==projectId||input.conversationId!==sending.conversationId||
      input.requestId!==sending.operationId)throw Error('LAB_MEETING_POST_SCOPE_UNVERIFIED');
   if(!reserve(identity.data,sending.actor,input.requestId))throw Error('LAB_MEETING_ALREADY_ATTEMPTED');
   markAttempt(sending.actor);
   return client.postPlanReviewMessage({...input,text:input.text.replace(/\r?\n/g,' ')});
  }
 });
 const transport=createChatDockPlanReviewTransport({client:modeClient,scopes:[{projectKey:labKey,projectId,accountId}]});
 const member=s=>{
  const e=employees.get(s.memberId);
  if(!e||s.projectKey!==labKey||s.generation!==e.generation||s.sessionKey!==e.conversationId)throw Error('LAB_MEETING_TARGET_UNVERIFIED');
  return e;
 };
 const deny=async()=>{throw Error('LAB_MEETING_NO_EXECUTION');};
 const service=openTeamService({dataRoot:identity.data,workspaceRoot:join(identity.data,'onboarding-inert-workspace'),providers:new Map(),adapters:{
  policy:async p=>({authorized:p===labKey,paused:true,allowPlanInvitations:true,allowHierarchicalPlanExecution:false}),
  resolveSession:async()=>null,resolveRepository:deny,resolveBase:deny,acquireLeases:deny,verifyLeases:deny,buildContext:deny,
  health:async()=>[],verifyTaskEvidence:deny,withSettlementLock:deny,verifyAcceptance:deny,revokeTaskAccess:deny,
  planReviewTransport:{
   async ready(s,stores){const e=member(s);return await selectChat(e)&&await transport.ready(s,stores);},
   async send(s,stores){
    const e=member(s);if(reviewsOnly&&e.actor==='C')throw Error('LAB_LEAD_RESEND_DENIED');if(sending)throw Error('LAB_MEETING_SINGLE_SEND_SCOPE');
    proof.invalidate();sending={actor:e.actor,conversationId:e.conversationId,operationId:s.operationId};
    try{return await authorizePost(e.conversationId,()=>transport.send(s,stores));}
    finally{sending=null;proof.invalidate();}
   },
   async inspect(s,stores){
    member(s);const r=await transport.inspect(s,stores);return r?{...r,reply:unwrapMeetingJSON(r.reply)}:null;
   }
  }
 }});
 const requests=openTeamProductRequests(join(identity.data,'product-requests.sqlite'));
 try{
  const before=await service.board(labKey);
  let row=reviewsOnly?requests.get(labKey,'575d526d-3e48-4999-a5c1-bc000cedfd51'):requests.promoteChat(labKey,meetingKey,requestBody);
  if(reviewsOnly&&row?.state!=='approved')throw Error('LAB_SAVED_PLAN_REQUIRED');
  if(row?.body!==requestBody||row.task_plan)throw Error('LAB_MEETING_REQUEST_CHANGED');
  if(row.state==='submitted')row=requests.propose(labKey,row.id,{expectedRevision:row.revision,proposal:rehearsalProposal});
  if(row.proposal!==rehearsalProposal)throw Error('LAB_MEETING_REQUEST_CHANGED');
  if(row.state==='proposed')row=requests.decide(labKey,row.id,{expectedRevision:row.revision,approve:true});
  if(row.state!=='approved'||row.task_plan)throw Error('LAB_MEETING_REQUEST_CHANGED');
  const board=()=>service.board(labKey);
  const planFrom=(b,args)=>b.taskPlanReviews.find(x=>x.requestId===args.id&&x.requestRevision===args.requestRevision);
  const adapter={
   async room(args){
    const plan=planFrom(await board(),args);
    return plan?service.readPlanRoom(labKey,{...args,version:plan.version}):null;
   },
   async plan(args){
    const plan=planFrom(await board(),args);
    return plan?.nodes.map(x=>({id:x.id,kind:x.kind,title:x.title,actor:employees.get(x.memberId)?.actor,dependsOn:x.dependsOn,acceptance:x.acceptance}));
   },
   sendLead:args=>service.sendLeadPlanDraft(labKey,args),readLead:args=>service.reconcileLeadPlanDraft(labKey,args),
   sendReview:args=>service.sendPlanInvitation(labKey,args),readReview:args=>service.reconcilePlanInvitation(labKey,args)
  };
  const result=await runSnakePlanMeeting({ids,request:row,adapter,progress:onProgress,reviewsOnly});
  const after=await board();
  if(after.tasks.length!==before.tasks.length||after.dispatches.length!==before.dispatches.length)throw Error('LAB_MEETING_UNEXPECTED_TASK_CHANGE');
  return {...result,requestId:row.id,tasksCreated:0,taskDispatchesAdded:0,projectProofMetrics:proof.metrics()};
 }finally{requests.close();await service.close();}
}
