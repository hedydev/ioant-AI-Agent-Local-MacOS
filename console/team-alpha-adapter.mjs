import {loadOrdinaryChromeConfig} from './team-ordinary-chrome-config.mjs';
import {loadProviderNodeDirectory,resolveDefaultProviderToken} from './team-provider-node-config.mjs';
import {createEmployeeBindingHealth,readProjectChatMembership} from './team-employee-binding-health.mjs';
import {createChatDockHandoffRevocation} from './team-chatdock-revocation.mjs';
import {createValidationArchive} from './team-validation-archive.mjs';
import {createOpenClawExecutionWatch} from './team-openclaw-execution-watch.mjs';
import {createTeamAlProjectClient} from './team-al-project-client.mjs';
import {createTeamProjectSetup} from './team-project-setup.mjs';
import {inspectProviderRuntime,verifyChatDockMembership,inspectProviderActivity} from './team-chatdock-verification.mjs';
import {createChatDockEnrollmentTransport} from './team-chatdock-enrollment-transport.mjs';
import {createManagedTeamRoutes} from './team-managed-staffing-routes.mjs';
import {createChatDockPlanReviewTransport} from './team-chatdock-plan-review-transport.mjs';
import {createChatDockEmployeeDialogue} from './team-chatdock-employee-dialogue.mjs';
import {createChatDockInitialTask} from './team-chatdock-initial-task.mjs';
import {createChatDockClient} from './team-chatdock-client.mjs';
import {createTeamLocalScreenshotPoster,createTeamLocalOwnerFilePoster} from './team-screenshot-local-bridge.mjs';
import {createTeamRepositoryTargets} from './team-repository-target.mjs';
import {createTeamPhaseBranch} from './team-phase-branch.mjs';
import {readFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {productDraftVersion,productSkillIds} from './team-product-skill-drafts.mjs';
import {isAbsolute,join} from 'node:path';
export async function createTeamConfiguration(){
 const ordinaryChromeConfig=loadOrdinaryChromeConfig(process.env.OPENCLAW_ORDINARY_CHROME_CONFIG);
 const root=process.env.OPENCLAW_TEAM_ALPHA_ROOT,catalog=process.env.OPENCLAW_TEAM_PROJECT_CATALOG;
 if(!isAbsolute(root??'')||!isAbsolute(catalog??''))throw Error('alpha_root_and_catalog_required');
 const raw=JSON.parse(readFileSync(catalog,'utf8'));
 if(!Array.isArray(raw.projects))throw Error('invalid_project_catalog');
 const projects=new Map(raw.projects.map(p=>[p.projectKey,p]));
 const managedProjects=new Map();
 const rawNodePilot=process.env.OPENCLAW_TEAM_LAB_NODE_CHAT_SCOPE;
 const nodeChatPilot=rawNodePilot&&process.env.OPENCLAW_TEAM_LAB_NODE_SELECTION==='1'?JSON.parse(rawNodePilot):null;
 const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
 if(rawNodePilot&&(!nodeChatPilot||
    projects.size!==1||!projects.has('ai-team-lab')||!process.env.OPENCLAW_CHATDOCK_NODE_CATALOG||
    !id(nodeChatPilot.registryAccountId)||!/^g-p-[a-f0-9]{32}$/.test(nodeChatPilot.projectId??'')||
    !Array.isArray(nodeChatPilot.conversationIds)||!nodeChatPilot.conversationIds.length||
    nodeChatPilot.conversationIds.length>8||!nodeChatPilot.conversationIds.every(id)))throw Error('invalid_lab_node_chat_scope');
 const operatorNodeWorkChat=process.env.OPENCLAW_TEAM_LAB_OPERATOR_WORKCHAT==='1';
 const editableScope=projects.get('ai-team-lab')?.ownerLeadProposal;
 if(operatorNodeWorkChat&&(process.env.OPENCLAW_TEAM_LAB_NODE_SELECTION!=='1'||process.env.OPENCLAW_ENABLE_OWNER_WORK_CHAT!=='1'||
    process.env.OPENCLAW_ENABLE_OWNER_LEAD_PROPOSAL!=='1'||projects.size!==1||!process.env.OPENCLAW_CHATDOCK_NODE_CATALOG||
    editableScope?.mode!=='authorized-provider-v1'||!id(editableScope.accountId)||!/^g-p-[a-f0-9]{32}$/.test(editableScope.providerProjectId??'')))
  throw Error('operator_lab_node_work_chat_scope_invalid');
 const providerNodeDirectory=loadProviderNodeDirectory(process.env.OPENCLAW_CHATDOCK_NODE_CATALOG,
  {pilotWriteConversations:nodeChatPilot?.conversationIds??[],operatorWorkChatProjectId:operatorNodeWorkChat?editableScope.providerProjectId:null,isManagedWorkChatProject:pid=>operatorNodeWorkChat&&[...managedProjects.values()].some(p=>p.providerProjectId===pid&&managedStaffing(p.projectKey))});
 if(operatorNodeWorkChat&&typeof providerNodeDirectory?.verifyCandidate!=='function')throw Error('operator_lab_provider_catalog_unavailable');
 const allowed=p=>projects.has(p)||managedProjects.has(p);
 const pilot=raw.employeeScreenshotPilot;
 const reviewEnabled=pilot?.enableReview===true;
 if(reviewEnabled&&(!/^[A-Za-z0-9_-]{1,128}$/.test(pilot.projectKey??'')||(pilot.artifacts!==undefined&&!Array.isArray(pilot.artifacts))))throw Error('screenshot_pilot_configuration_invalid');
 const screenshotReviewAllowed=p=>reviewEnabled&&p===pilot.projectKey&&allowed(p);
 const screenshotOperatorActions=new Set(['prepareScreenshotReview','decideScreenshotReview','registerScreenshotEvidence']);
 const transferEnabled=reviewEnabled&&pilot.enableTransfer===true;
 const checkouts=raw.projects.filter(p=>p.executionRepository!==undefined);
 const repositories=checkouts.length?createTeamRepositoryTargets({root:raw.approvedRepositoryRoot,
  targets:checkouts.map(p=>({...p.executionRepository,projectKey:p.projectKey}))}):null;
 const defaultNode=process.env.OPENCLAW_CHATDOCK_DEFAULT_NODE;
 const token=defaultNode?resolveDefaultProviderToken({catalogPath:process.env.OPENCLAW_CHATDOCK_NODE_CATALOG,nodeId:defaultNode,
  baseUrl:process.env.OPENCLAW_CHATDOCK_URL??'http://127.0.0.1:38473'}):process.env.OPENCLAW_CHATDOCK_PROVIDER_TOKEN;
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
 const ownerChatScopes=process.env.OPENCLAW_ENABLE_OWNER_WORK_CHAT==='1'?ownerScopes.filter(s=>s.projectKey==='ai-team-lab'):[];
 if(nodeChatPilot&&process.env.OPENCLAW_ENABLE_OWNER_WORK_CHAT==='1'&&!ownerChatScopes.some(s=>s.projectKey==='ai-team-lab'&&s.accountId===nodeChatPilot.registryAccountId&&s.projectId===nodeChatPilot.projectId))throw Error('mixed_lab_owner_scope_mismatch');
 const ownerChatAllowed=p=>nodeChatPilot&&p==='ai-team-lab'||ownerChatScopes.some(s=>s.projectKey===p);
 const ownerChatActions=new Set(['listOwnerWorkChat','sendOwnerWorkChat','reconcileOwnerWorkChat','promoteOwnerWorkChatToRequest']);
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
  ...(ownerChatScopes.length?{ownerWorkChatWriteScopes:ownerChatScopes}:{}),...(enable?{enrollmentWriteScopes:scopes}:{}),...(transportScopes.length?{planReviewWriteScopes:transportScopes}:{}),...(dialogueEnabled?{employeeDialogueWriteScopes:dialogueScopes}:{}),...(initialTaskEnabled?{initialTaskWriteScopes:initialTaskScopes}:{})}):null;
 const handoffScopes=process.env.OPENCLAW_ENABLE_OWNER_SIGNED_HANDOFF==='1'?ownerChatScopes.filter(s=>scopes.some(e=>
  e.projectKey===s.projectKey&&e.accountId===s.accountId&&e.projectId===s.projectId)):[]; 
 const handoffVerifier=handoffScopes.length?createChatDockHandoffRevocation({client:chatdock,scopes:handoffScopes}):null;
 const legacyEnrollment=enable?createChatDockEnrollmentTransport({client:chatdock,scopes}):null;
 const planReviewTransport=transportScopes.length?createChatDockPlanReviewTransport({client:chatdock,scopes:transportScopes}):null;
 const dialogue=dialogueEnabled?createChatDockEmployeeDialogue({client:chatdock,scopes:dialogueScopes}):null;
 const setupRoot=process.env.OPENCLAW_TEAM_SETUP_ROOT,setupAccount=process.env.OPENCLAW_TEAM_SETUP_PROVIDER_ACCOUNT;
 const setup=setupRoot?createTeamProjectSetup({client:setupAccount?chatdock:null,root:setupRoot,accountId:setupAccount}):null;
 const alUrl=process.env.OPENCLAW_TEAM_AL_PROJECT_URL;
 const alProjects=alUrl&&setup?createTeamAlProjectClient({baseUrl:alUrl,token}):null;
 const managedReadActions=new Set(['getProjectWorkState','setProjectWorkState','board','readEmployeeBindingHealth','readProviderNodeBindingHealth','readEmployeeChatRegistry','readSkillVersion','listProjectDocuments','readProjectDocument','listBehavior','listPlanRooms','readPlanRoom','chatdockStatus','listProductSkillDrafts',
  'getChatProject','standaloneChatProjectOptions','linkStandaloneChatProject','provisionStandaloneChatProject','listEmployeeChats','listEmployeeChatCreations','submitProductRequest','decideProductRequest']);
 const openclawExecutionWatch=process.env.OPENCLAW_TEAM_EXECUTION_WATCH==='1'?createOpenClawExecutionWatch({targets:()=>[
  ...checkouts.map(x=>({projectKey:x.projectKey,path:x.executionRepository.path})),
  ...[...managedProjects.values()].map(x=>({projectKey:x.projectKey,path:x.workingDirectory}))
 ]}):null;
 managedReadActions.add('openclawExecutionStatus');
 const initialTaskDelivery=initialTaskEnabled?createChatDockInitialTask({client:chatdock,scopes:initialTaskScopes}):null;
 const managedStaffing=p=>process.env.OPENCLAW_ENABLE_MANAGED_PROJECT_STAFFING==='1'&&managedProjects.has(p);
 const baseUrl=process.env.OPENCLAW_CHATDOCK_URL??'http://127.0.0.1:38473';
 const managedRoutes=createManagedTeamRoutes({managedProjects,accountId:setupAccount,staticScopes:[...scopes,...ownerChatScopes],
  enabled:p=>managedStaffing(p)&&enable&&!!token&&!!setup,
  verifyProject:id=>setup.verifyChatProject(id),
  makeEnrollment:s=>createChatDockEnrollmentTransport({scopes:[s],client:createChatDockClient({token,baseUrl,enrollmentWriteScopes:[s]})}),
  makeOwnerClient:s=>createChatDockClient({token,baseUrl,ownerWorkChatWriteScopes:[s]})});
 const managedStaffingActions=new Set(['roleMergePreview','roleMergeStatus','prepareRoleMerge','sendRoleMerge','finishRoleMerge','cancelRoleMerge','prepareGameProductRole','startLeadSuccession','bootstrapManagedLeader','previewTeamRecruitment','recruitTeam','recruitTalent','setDirectSuperior','employeeProviderNodeOptions','saveEmployeeProviderNode','employeeOrdinaryProfileOptions','saveEmployeeOrdinaryProfile']);
 const enrollment=process.env.OPENCLAW_ENABLE_MANAGED_PROJECT_STAFFING==='1'?managedRoutes.enrollment(legacyEnrollment):legacyEnrollment;
 const scopeFor=p=>scopes.find(s=>s.projectKey===p)??managedRoutes.scope(p);
 const managedOwnerScope=p=>process.env.OPENCLAW_ENABLE_OWNER_WORK_CHAT==='1'?managedRoutes.scope(p):null;
 // Formal proposal is an independent, explicit opt-in; no general worker or task dispatch permission.
 const ordinaryProposalProjects=new Set((process.env.OPENCLAW_TEAM_ORDINARY_OWNER_PROPOSAL_PROJECTS??'').split(',').map(v=>v.trim()).filter(Boolean));
 if([...ordinaryProposalProjects].some(p=>!(/^[A-Za-z0-9_-]{1,128}$/.test(p))||!ordinaryChromeConfig?.hasCreationScope(p)))throw Error('ordinary_owner_proposal_project_denied');
 const ordinaryProposalAllowed=p=>ordinaryProposalProjects.has(p)&&!!managedOwnerScope(p)&&ordinaryChromeConfig?.hasCreationScope(p)===true;
 const ordinaryProposalActions=new Set(['sendOwnerLeadProposal','reconcileOwnerLeadProposal','reviewOwnerLeadProposal','answerOwnerLeadClarification']);
 const ordinaryPlanProjects=new Set((process.env.OPENCLAW_TEAM_ORDINARY_PLAN_REVIEW_PROJECTS??'').split(',').map(v=>v.trim()).filter(Boolean));
 if([...ordinaryPlanProjects].some(p=>!ordinaryProposalProjects.has(p)))throw Error('ordinary_plan_review_project_denied');
 const ordinaryPlanAllowed=p=>ordinaryPlanProjects.has(p)&&ordinaryProposalAllowed(p);
 const ordinaryPlanActions=new Set(['sendPlanInvitation','reconcilePlanInvitation','sendLeadPlanDraft','reconcileLeadPlanDraft','sendLeadPlanFinalization','reconcileLeadPlanFinalization','reviewObservedLeadRevision','reviewObservedLeadRevisionDraft']);
 const enrollmentActions=new Set(['retryUnsubmittedEmployeeChat','lostEmployeeChatNodeOptions','prepareLostEmployeeChatReplacement','createEmployeeChat','reconcileEmployeeChatCreation','advanceEmployeeChatEnrollment','initializeEmployeeChat','reconcileEmployeeInitialization','retryUnsubmittedEmployeeInitialization']);
 const bridgePath=process.env.OPENCLAW_SCREENSHOT_BRIDGE_CONFIG;
 if(transferEnabled&&(!bridgePath||!token||!chatdock))throw Error('screenshot_local_bridge_not_configured');
 const screenshotPoster=transferEnabled?createTeamLocalScreenshotPoster({configPath:bridgePath,baseUrl:process.env.OPENCLAW_CHATDOCK_URL,token}):null;
 const ownerPoster=transferEnabled&&pilot.allowOwnerFiles===true?createTeamLocalOwnerFilePoster({configPath:bridgePath,baseUrl:process.env.OPENCLAW_CHATDOCK_URL,token}):null;
 const denied=async()=>{throw Error('alpha_execution_disabled');};
 const secretaryProjects=(process.env.OPENCLAW_TEAM_SECRETARY_PROJECTS??'').split(',').map(v=>v.trim()).filter(Boolean);
 if(secretaryProjects.some(p=>!(/^[A-Za-z0-9_-]{1,128}$/.test(p))||!allowed(p)))throw Error('secretary_pilot_project_denied');
 const secretaryActions=new Set(['secretarySubmit','secretaryList','secretarySettings','updateSecretarySettings','secretaryStatus','secretaryReview','secretaryAccept']);
 return {dataRoot:join(root,'team-data'),workspaceRoot:join(root,'team-workspaces'),providers:new Map(),
  authorizeProjectSetup:async principal=>!!setup&&principal?.kind==='local-console',
  authorizeTalent:async principal=>principal?.kind==='local-console',
  authorizeOperator:async(principal,{projectKey,action})=>secretaryActions.has(action)?principal?.kind==='local-console'&&allowed(projectKey)&&secretaryProjects.includes(projectKey):principal?.kind==='local-console'&&allowed(projectKey)&&(!ownerChatActions.has(action)||ownerChatAllowed(projectKey)||!!managedOwnerScope(projectKey)&&action!=='sendOwnerWorkChatAttachments')&&(!managedProjects.has(projectKey)||managedReadActions.has(action)||ordinaryProposalAllowed(projectKey)&&ordinaryProposalActions.has(action)||ordinaryPlanAllowed(projectKey)&&ordinaryPlanActions.has(action)||screenshotReviewAllowed(projectKey)&&screenshotOperatorActions.has(action)||managedStaffing(projectKey)&&(managedStaffingActions.has(action)||enrollmentActions.has(action)||ownerChatActions.has(action)))&&(!enrollmentActions.has(action)||!!scopeFor(projectKey))&&(!['sendPlanInvitation','reconcilePlanInvitation','sendLeadPlanDraft','reconcileLeadPlanDraft','sendLeadPlanFinalization','reconcileLeadPlanFinalization','reviewObservedLeadRevision','reviewObservedLeadRevisionDraft'].includes(action)||reviewAllowed(projectKey)||ordinaryPlanAllowed(projectKey))&&!['start','tick','bindMember','reconcile','reconcileResponse','reconcileMessageResponse'].includes(action),
  adapters:{async readProductSkillDraft(p,{id,revision,path}){
   if(!managedStaffing(p)||revision!==productDraftVersion||!productSkillIds.includes(id)||path!=='skills/'+id+'/SKILL.md')throw Error('product_draft_scope_denied');
   const result=await promisify(execFile)('/usr/bin/git',['-C',join(root,'..','hero-skills'),'show',revision+':'+path],{encoding:'utf8',timeout:10000,maxBuffer:65536});return result.stdout;
  },ordinaryChromeConfig,secretaryProjects,secretaryRequireBoundText:true,providerNodeDirectory,nodeChatPilot,operatorNodeWorkChat,providerNodeSelectionEnabled:process.env.OPENCLAW_TEAM_LAB_NODE_SELECTION==="1",openclawExecutionWatch,employeeBindingHealth:createEmployeeBindingHealth({client:chatdock,scopeFor}),
  async verifyMissingEmployeeChat({projectKey,accountId,projectId,conversationId}){
   const scope=scopeFor(projectKey);
   if(!chatdock||scope?.accountId!==accountId||scope.projectId!==projectId)return false;
   const proof=await readProjectChatMembership(chatdock,{accountId,projectId,chatIds:[conversationId]});
   if(!proof.known||proof.found.has(conversationId))return false;
   try{const active=await chatdock.activeJob(accountId,conversationId);return active?.job===null&&!active.uncertainJob&&active.runtime?.active!==true;}catch{return false;}
  },...(handoffVerifier?{verifyEmployeeAccessRevoked:handoffVerifier}:{}),validationArchive:createValidationArchive(process.env.OPENCLAW_TEAM_VALIDATION_ARCHIVE),ownerWorkChat:(ownerChatScopes.length||process.env.OPENCLAW_ENABLE_MANAGED_PROJECT_STAFFING==='1'&&!!chatdock)?{client:managedRoutes.attachOwnerClient(ownerPoster?{...chatdock,postOwnerWorkChatAttachments:ownerPoster}:chatdock),scopes:ownerChatScopes,resolveScope:managedOwnerScope,...(ownerPoster?{allowAttachments:async s=>screenshotReviewAllowed(s.projectKey)}:{})}:null,inspectProjectDocumentsTarget:repositories?async p=>{
   if(!checkouts.some(t=>t.projectKey===p))return null;
   try{return await repositories.inspect(p);}catch{return {verified:false};}
  }:null,projectSetup:setup?{...setup,alProjects,workspaceLabel:p=>projects.get(p)?.label,register:r=>managedProjects.set(r.projectKey,r)}:null,...enrollment,...dialogue,preparePhaseBranch:repositories?createTeamPhaseBranch({targets:repositories}):null,initialTaskDelivery,planReviewTransport,ordinaryPlanReviewEnabled:ordinaryPlanAllowed,creationClient:chatdock,listChatDockProfiles:async()=>{if(!chatdock)return [];const result=await chatdock.accounts();return (result.accounts??[]).filter(a=>a.authorized===true&&a.state==='ready'&&a.id===a.profileId).map(a=>({id:a.id,name:a.name}));},inspectEmployeeChat:async scope=>{if(!chatdock)return {verified:false,reason:'provider_not_configured',activity:'unknown'};try{const result=await verifyChatDockMembership(chatdock,scope);return {...result,activity:result.verified?inspectProviderActivity(await chatdock.activeJob(scope.accountId,scope.conversationId)):'unknown'};}catch{return {verified:false,reason:'provider_read_failed',activity:'unknown'};}},chatdockStatus:async(projectKey,{includeDiagnostics=true}={})=>{
   if(!chatdock)return {configured:false,reachable:false};
   let runtime;try{runtime=inspectProviderRuntime(await chatdock.runtime());}catch(e){return {configured:true,reachable:false,reason:['chatdock_http_401','chatdock_http_403'].includes(e?.message)?'authorization_failed':'connection_failed'};}
   if(!runtime.compatible)return {configured:true,reachable:true,...runtime,ready:false};
   try{
    const result=await chatdock.accounts();
    if(!Array.isArray(result.accounts))throw Error('provider_accounts_unverified');
    const ready=result.accounts.some(a=>a?.authorized===true&&a.state==='ready'&&a.id===a.profileId);
    const scope=ownerChatScopes.find(p=>p.projectKey===projectKey);
    let diagnostics=null;
    if(includeDiagnostics&&scope&&result.accounts.some(a=>a?.profileId===scope.accountId))
     diagnostics=await chatdock.diagnosticSummary(scope.accountId).catch(()=>null);
    return {configured:true,reachable:true,...runtime,accountsChecked:true,ready:runtime.ready&&ready,diagnostics};
   }catch{return {configured:true,reachable:true,...runtime,accountsChecked:false,ready:false};}
  },employeeScreenshotTransport:screenshotPoster?{client:chatdock,postScopedAttachment:screenshotPoster,resolveArtifact:denied}:null,employeeScreenshotPilot:reviewEnabled?{projectKey:pilot.projectKey,artifacts:pilot.artifacts??[],allowQaScreenshotWithoutIndividualReview:pilot.allowQaScreenshotWithoutIndividualReview===true,authorizeOwner:async ({projectKey,principal})=>principal?.kind==='local-console'&&screenshotReviewAllowed(projectKey)}:null,policy:async p=>({authorized:allowed(p),allowEmployeeScreenshotTransfer:transferEnabled&&screenshotReviewAllowed(p),allowQaScreenshotWithoutIndividualReview:transferEnabled&&screenshotReviewAllowed(p)&&pilot.allowQaScreenshotWithoutIndividualReview===true,allowEmployeeScreenshotReview:screenshotReviewAllowed(p),allowPlanInvitations:reviewAllowed(p),allowOwnerLeadProposal:ownerAllowed(p),allowOrdinaryOwnerLeadProposal:ordinaryProposalAllowed(p),allowOrdinaryPlanInvitations:ordinaryPlanAllowed(p),allowLeadSuccession:!!scopeFor(p)&&(ownerChatAllowed(p)||!!managedOwnerScope(p))&&(!managedProjects.has(p)||managedStaffing(p)),allowManagedProjectStaffing:managedStaffing(p),allowRoleMerge:managedStaffing(p),allowRoleMergeRetirement:managedStaffing(p)&&!!handoffVerifier&&handoffScopes.some(s=>s.projectKey===p),allowGameProductRecruitment:managedStaffing(p),allowOwnerWorkChat:ownerChatAllowed(p)||!!managedOwnerScope(p),allowEmployeeChatReplacement:handoffScopes.some(s=>s.projectKey===p),paused:true,requireV1Readiness:true,requireOnboarding:true,
   ...(scopeFor(p)?{allowEmployeeChatCreation:true,allowEmployeeInitialization:true,allowLostEmployeeChatReplacement:true,employeeChatAccountId:scopeFor(p).accountId}:{})}),resolveSession:async()=>null,resolveRepository:repositories?.resolveRepository??denied,resolveBase:repositories?.resolveBase??denied,acquireLeases:denied,verifyLeases:async()=>false,buildContext:denied,health:async()=>[],verifyTaskEvidence:async()=>false,withSettlementLock:denied,verifyAcceptance:async()=>false,revokeTaskAccess:async()=>false},
  initialProjects:[...projects.values()]
 };
}

