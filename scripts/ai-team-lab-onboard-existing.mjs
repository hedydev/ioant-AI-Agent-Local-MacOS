import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {openTeamService} from '../console/team-service.mjs';
import {createChatDockEnrollmentTransport} from '../console/team-chatdock-enrollment-transport.mjs';
import {createLabProjectProofWindow} from './ai-team-lab-project-proof-window.mjs';
import {scopedLeadRecovery} from './ai-team-lab-recover-lead.mjs';
import {labKey,readLocalLabReadiness} from './ai-team-lab-mac-preflight.mjs';

export async function runExistingOnboarding(employees,{start,reconcile,onStep=()=>{},allowSend,clock=Date.now,delay=sleep,maxWaitMs=55000}){
 const rows=[];
 for(const e of [...employees].sort((a,b)=>b.actor.localeCompare(a.actor))){
  onStep(e.actor);
  let result;
  try{result=await reconcile(e);}catch(error){
   if(error.message!=='employee_initialization_receipt_missing')throw error;
   if(!allowSend){rows.push({actor:e.actor,state:'not_started',ready:false});continue;}
   result=await start(e);
  }
  const began=clock();
  while(allowSend&&!result.ready&&result.phase==='reconciliation_required'&&clock()-began<maxWaitMs){
   await delay(7000);result=await reconcile(e);
  }
  rows.push({actor:e.actor,state:result.ready?'ready':result.phase,ready:result.ready===true});
  if(allowSend&&!result.ready)break;
 }
 return rows;
}

export function selectLabDevelopers(employees,readiness){
 if(!readiness.onboardingCurrent?.includes('C'))throw Error('LAB_LEAD_RECEIPT_REQUIRED');
 const selected=employees.filter(e=>e.actor==='A'||e.actor==='B');
 if(selected.length!==2||new Set(selected.map(e=>e.actor)).size!==2||selected.some(e=>e.id!=='lab-developer-'+e.actor.toLowerCase()||e.role!=='developer'))
  throw Error('LAB_DEVELOPER_SCOPE_UNVERIFIED');
 return selected;
}

export async function initializeBoundLab({identity,client,allowSend,selectChat,authorizePost,markAttempt,onStep,onInspection=()=>{},recoverLead=false,afterDraftCleanup=false,onRecovery=()=>{},onProofMetrics=()=>{},benchmarkLead=false,developersOnly=false}){
 const pins=new Map(identity.employees.map(e=>[e.id,e]));
 const local=readLocalLabReadiness(identity);
 if(benchmarkLead&&(!local.onboardingCurrent.includes('C')||allowSend))throw Error('LAB_BENCHMARK_REQUIRES_EXISTING_C_RECEIPT');
 if(local.registryVerified.length!==3||local.onboardingIssues.some(e=>e.reason==='role_profile_missing'))throw Error('LAB_ONBOARDING_SCOPE_UNVERIFIED');
 const targets=developersOnly?selectLabDevelopers(identity.employees,local):identity.employees;
 const recovery=recoverLead?scopedLeadRecovery({identity,client,afterDraftCleanup,report:onRecovery}):null;
 const proofs=createLabProjectProofWindow(recovery?.client??client,{accountId:identity.accountId,
  projectId:identity.providerProjectId,conversationIds:identity.employees.map(e=>e.conversationId)});
 const transport=createChatDockEnrollmentTransport({client:proofs.client,inspectionOnly:!allowSend,...(recovery?{receiptRequestId:recovery.receiptRequestId}:{}),onInspection:({memberId,state})=>onInspection(pins.get(memberId).actor,state),scopes:[{projectKey:labKey,projectId:identity.providerProjectId,accountId:identity.accountId}]});
 const check=s=>{
  const e=pins.get(s.memberId);
  if(!e||s.projectKey!==labKey||e.generation!==s.generation||e.conversationId!==s.sessionKey)throw Error('LAB_ONBOARDING_SCOPE_UNVERIFIED');
  return e;
 };
 const sendVerified=async(e,s,stores)=>{
  // Re-read project scope immediately before any write and after reconciliation begins.
  proofs.invalidate();
  try{return await authorizePost(e.conversationId,async()=>{
   markAttempt();return transport.employeeOnboardingTransport.send(s,stores);
  });}finally{proofs.invalidate();}
 };
 const deny=async()=>{throw Error('LAB_EXECUTION_DISABLED');};
 const service=openTeamService({dataRoot:identity.data,workspaceRoot:join(identity.data,'onboarding-inert-workspace'),providers:new Map(),
  adapters:{
   policy:async p=>({authorized:p===labKey,requireOnboarding:true,allowEmployeeInitialization:true,allowKnownUnsubmittedInitializationRecovery:recoverLead,paused:true}),
   resolveProjectBrief:async()=> 'AI-Team-Lab 隔离验收。只接收岗位规则和身份初始化。此轮没有开发、测试或发布任务。',
   resolveSession:async()=>null,resolveRepository:deny,resolveBase:deny,acquireLeases:deny,verifyLeases:deny,
   buildContext:deny,health:async()=>[],verifyTaskEvidence:deny,withSettlementLock:deny,verifyAcceptance:deny,revokeTaskAccess:deny,
   resolveSessionEvidence:async(s,stores)=>{check(s);return transport.resolveSessionEvidence(s,stores);},
   employeeOnboardingTransport:{
    async send(s,stores){
     const e=check(s);
     if(!targets.includes(e)||!allowSend||!await selectChat(e))throw Error('LAB_ONBOARDING_TARGET_NOT_IDLE');
     const m=stores.members.get(labKey,e.id);
     if(m.generation!==e.generation||m.session_key!==e.conversationId||m.state!=='idle'||m.task_id!==null)throw Error('LAB_ONBOARDING_SCOPE_UNVERIFIED');
     return sendVerified(e,s,stores);
    },
    ...(recovery?{recoverUnsubmitted:async(s,stores)=>{
     const e=check(s);
     if(e.actor!=='C'||!await selectChat(e))throw Error('LAB_ONBOARDING_TARGET_NOT_IDLE');
     return recovery.recover(s,()=>sendVerified(e,s,stores));
    }}:{}),
    inspect(s,stores){check(s);return transport.employeeOnboardingTransport.inspect(s,stores);}
   }
  }
 });
 try{
  if(recovery){
   const {lead}=recovery;onStep(lead.actor);
   let result=await service.reconcileEmployeeInitialization(labKey,{memberId:lead.id,generation:lead.generation,recoverUnsubmitted:true});
   if(!result.ready){
    const retryState=await recovery.readRetryState();
    if(retryState==='pending'){
     await sleep(12000);
     result=await service.reconcileEmployeeInitialization(labKey,{memberId:lead.id,generation:lead.generation});
    }
   }
   return [{actor:lead.actor,state:result.phase,ready:result.ready===true}];
  }
  return await runExistingOnboarding(benchmarkLead?targets.filter(e=>e.actor==='C'):targets,{allowSend,onStep,
   start:e=>service.initializeEmployeeChat(labKey,{memberId:e.id,chatId:e.conversationId,expectedGeneration:e.generation-1}),
   reconcile:e=>service.reconcileEmployeeInitialization(labKey,{memberId:e.id,generation:e.generation})});
 }finally{onProofMetrics(proofs.metrics());await service.close();}
}
