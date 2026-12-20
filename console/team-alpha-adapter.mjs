import {createTeamAlProjectClient} from './team-al-project-client.mjs';
import {createTeamProjectSetup} from './team-project-setup.mjs';
import {inspectProviderRuntime,verifyChatDockMembership,inspectProviderActivity} from './team-chatdock-verification.mjs';
import {createChatDockEnrollmentTransport} from './team-chatdock-enrollment-transport.mjs';
import {createChatDockPlanReviewTransport} from './team-chatdock-plan-review-transport.mjs';
import {createChatDockEmployeeDialogue} from './team-chatdock-employee-dialogue.mjs';
import {createChatDockInitialTask} from './team-chatdock-initial-task.mjs';
import {createChatDockClient} from './team-chatdock-client.mjs';
import {createTeamRepositoryTargets} from './team-repository-target.mjs';
import {createTeamPhaseBranch} from './team-phase-branch.mjs';
import {readFileSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
export async function createTeamConfiguration(){
 const root=process.env.OPENCLAW_TEAM_ALPHA_ROOT,catalog=process.env.OPENCLAW_TEAM_PROJECT_CATALOG;
 if(!isAbsolute(root??'')||!isAbsolute(catalog??''))throw Error('alpha_root_and_catalog_required');
 const raw=JSON.parse(readFileSync(catalog,'utf8'));
 if(!Array.isArray(raw.projects))throw Error('invalid_project_catalog');
 const projects=new Map(raw.projects.map(p=>[p.projectKey,p]));
 const managedProjects=new Map();
 const allowed=p=>projects.has(p)||managedProjects.has(p);
 const checkouts=raw.projects.filter(p=>p.executionRepository!==undefined);
 const repositories=checkouts.length?createTeamRepositoryTargets({root:raw.approvedRepositoryRoot,
  targets:checkouts.map(p=>({...p.executionRepository,projectKey:p.projectKey}))}):null;
 const token=process.env.OPENCLAW_CHATDOCK_PROVIDER_TOKEN;
 const requested=raw.projects.filter(p=>p.employeeEnrollment!==undefined);
 const enable=process.env.OPENCLAW_ENABLE_EMPLOYEE_ENROLLMENT==='1';
 const scopes=enable?requested.map(p=>{
  if(p.employeeEnrollment?.mode!=='authorized-provider-v1')throw Error('chatdock_enrollment_mode_required');
  return {projectKey:p.projectKey,accountId:p.employeeEnrollment.accountId,projectId:p.employeeEnrollment.providerProjectId};
 }):[];
 if(enable&&(!token||!scopes.length))throw Error('chatdock_enrollment_config_required');
 const planReviewEnabled=process.env.OPENCLAW_ENABLE_PLAN_REVIEW_INVITES==='1';
 const reviewScopes=planReviewEnabled?raw.projects.filter(p=>p.planReviewInvites!==undefined).map(p=>{
  if(p.planReviewInvites?.mode!=='authorized-provider-v1')throw Error('chatdock_plan_review_mode_required');
  return {projectKey:p.projectKey,accountId:p.planReviewInvites.accountId,projectId:p.planReviewInvites.providerProjectId};
 }):[];
 if(planReviewEnabled&&(!token||!reviewScopes.length))throw Error('chatdock_plan_review_config_required');
 const reviewAllowed=p=>reviewScopes.some(s=>s.projectKey===p);
 const ownerEnabled=process.env.OPENCLAW_ENABLE_OWNER_LEAD_PROPOSAL==='1';
 const ownerScopes=ownerEnabled?raw.projects.filter(p=>p.ownerLeadProposal!==undefined).map(p=>{
  if(p.ownerLeadProposal?.mode!=='authorized-provider-v1')throw Error('chatdock_owner_proposal_mode_required');
  return {projectKey:p.projectKey,accountId:p.ownerLeadProposal.accountId,projectId:p.ownerLeadProposal.providerProjectId};
 }):[];
 if(ownerEnabled&&(!token||!ownerScopes.length))throw Error('chatdock_owner_proposal_config_required');
 const ownerAllowed=p=>ownerScopes.some(s=>s.projectKey===p);
 const reviewAndOwner=new Map(reviewScopes.map(s=>[s.projectKey,s]));
 for(const scope of ownerScopes){
  const old=reviewAndOwner.get(scope.projectKey);
  if(old&&(old.accountId!==scope.accountId||old.projectId!==scope.projectId))throw Error('chatdock_owner_proposal_scope_mismatch');
  reviewAndOwner.set(scope.projectKey,scope);
 }
 const transportScopes=[...reviewAndOwner.values()];
 const dialogueEnabled=process.env.OPENCLAW_ENABLE_EMPLOYEE_DIALOGUE==='1';
 const dialogueScopes=dialogueEnabled?raw.projects.filter(p=>p.employeeDialogue!==undefined).map(p=>{
  if(p.employeeDialogue?.mode!=='authorized-provider-v1')throw Error('chatdock_employee_dialogue_mode_required');
  return {projectKey:p.projectKey,accountId:p.employeeDialogue.accountId,projectId:p.employeeDialogue.providerProjectId};
 }):[];
 if(dialogueEnabled&&(!token||!dialogueScopes.length))throw Error('chatdock_employee_dialogue_config_required');
 const initialTaskEnabled=process.env.OPENCLAW_ENABLE_INITIAL_TASK_DELIVERY==='1';
 const initialTaskScopes=initialTaskEnabled?raw.projects.filter(p=>p.initialTaskDelivery!==undefined).map(p=>{
  if(p.initialTaskDelivery?.mode!=='authorized-provider-v1')throw Error('chatdock_initial_task_mode_required');
  return {projectKey:p.projectKey,accountId:p.initialTaskDelivery.accountId,projectId:p.initialTaskDelivery.providerProjectId};
 }):[];
 if(initialTaskEnabled&&(!token||!initialTaskScopes.length))throw Error('chatdock_initial_task_config_required');
 const chatdock=token?createChatDockClient({token,baseUrl:process.env.OPENCLAW_CHATDOCK_URL??'http://127.0.0.1:38473',
  ...(enable?{enrollmentWriteScopes:scopes}:{}),...(transportScopes.length?{planReviewWriteScopes:transportScopes}:{}),...(dialogueEnabled?{employeeDialogueWriteScopes:dialogueScopes}:{}),...(initialTaskEnabled?{initialTaskWriteScopes:initialTaskScopes}:{})}):null;
 const enrollment=enable?createChatDockEnrollmentTransport({client:chatdock,scopes}):null;
 const planReviewTransport=transportScopes.length?createChatDockPlanReviewTransport({client:chatdock,scopes:transportScopes}):null;
 const dialogue=dialogueEnabled?createChatDockEmployeeDialogue({client:chatdock,scopes:dialogueScopes}):null;
 const setupRoot=process.env.OPENCLAW_TEAM_SETUP_ROOT,setupAccount=process.env.OPENCLAW_TEAM_SETUP_PROVIDER_ACCOUNT;
 const setup=setupRoot?createTeamProjectSetup({client:setupAccount?chatdock:null,root:setupRoot,accountId:setupAccount}):null;
 const alUrl=process.env.OPENCLAW_TEAM_AL_PROJECT_URL;
 const alProjects=alUrl&&setup?createTeamAlProjectClient({baseUrl:alUrl,token}):null;
 const managedReadActions=new Set(['board','listBehavior','listPlanRooms','readPlanRoom','chatdockStatus','listProductSkillDrafts',
  'getChatProject','standaloneChatProjectOptions','linkStandaloneChatProject','provisionStandaloneChatProject','listEmployeeChats','listEmployeeChatCreations','submitProductRequest','decideProductRequest']);
 const initialTaskDelivery=initialTaskEnabled?createChatDockInitialTask({client:chatdock,scopes:initialTaskScopes}):null;
 const scopeFor=p=>scopes.find(s=>s.projectKey===p);
 const enrollmentActions=new Set(['createEmployeeChat','advanceEmployeeChatEnrollment','initializeEmployeeChat','reconcileEmployeeInitialization']);
 const denied=async()=>{throw Error('alpha_execution_disabled');};
 return {dataRoot:join(root,'team-data'),workspaceRoot:join(root,'team-workspaces'),providers:new Map(),
  authorizeProjectSetup:async principal=>!!setup&&principal?.kind==='local-console',
  authorizeTalent:async principal=>principal?.kind==='local-console',
  authorizeOperator:async(principal,{projectKey,action})=>principal?.kind==='local-console'&&allowed(projectKey)&&(!managedProjects.has(projectKey)||managedReadActions.has(action))&&(!enrollmentActions.has(action)||!!scopeFor(projectKey))&&(!['sendPlanInvitation','reconcilePlanInvitation','sendLeadPlanDraft','reconcileLeadPlanDraft','sendLeadPlanFinalization','reconcileLeadPlanFinalization'].includes(action)||reviewAllowed(projectKey))&&!['start','tick','bindMember','reconcile','reconcileResponse','reconcileMessageResponse'].includes(action),
  adapters:{projectSetup:setup?{...setup,alProjects,workspaceLabel:p=>projects.get(p)?.label,register:r=>managedProjects.set(r.projectKey,r)}:null,...enrollment,...dialogue,preparePhaseBranch:repositories?createTeamPhaseBranch({targets:repositories}):null,initialTaskDelivery,planReviewTransport,creationClient:chatdock,listChatDockProfiles:async()=>{if(!chatdock)return [];const result=await chatdock.accounts();return (result.accounts??[]).filter(a=>a.authorized===true&&a.state==='ready'&&a.id===a.profileId).map(a=>({id:a.id,name:a.name}));},inspectEmployeeChat:async scope=>{if(!chatdock)return {verified:false,reason:'provider_not_configured',activity:'unknown'};try{const result=await verifyChatDockMembership(chatdock,scope);return {...result,activity:result.verified?inspectProviderActivity(await chatdock.activeJob(scope.accountId,scope.conversationId)):'unknown'};}catch{return {verified:false,reason:'provider_read_failed',activity:'unknown'};}},chatdockStatus:async()=>{if(!chatdock)return {configured:false,reachable:false};try{const runtime=inspectProviderRuntime(await chatdock.runtime());return {configured:true,reachable:true,...runtime};}catch{return {configured:true,reachable:false};}},policy:async p=>({authorized:allowed(p),allowPlanInvitations:reviewAllowed(p),allowOwnerLeadProposal:ownerAllowed(p),paused:true,requireV1Readiness:true,requireOnboarding:true,
   ...(scopeFor(p)?{allowEmployeeChatCreation:true,allowEmployeeInitialization:true,employeeChatAccountId:scopeFor(p).accountId}:{})}),resolveSession:async()=>null,resolveRepository:repositories?.resolveRepository??denied,resolveBase:repositories?.resolveBase??denied,acquireLeases:denied,verifyLeases:async()=>false,buildContext:denied,health:async()=>[],verifyTaskEvidence:async()=>false,withSettlementLock:denied,verifyAcceptance:async()=>false,revokeTaskAccess:async()=>false},
  initialProjects:[...projects.values()]
 };
}

