import {builtinRoleDetails} from './team-talent-catalog.mjs';
import {defaultTeamRoleProfile} from './team-default-roles.mjs';
import {resolveRoleCapabilities} from './team-role-capabilities.mjs';
import {assertRecruitableRole,isConsultationOnlyRole} from './team-product-talent.mjs';
import {withOperatorBehavior} from './team-behavior-instrumentation.mjs';
import {projectMemberEnrollment} from './team-enrollment-status.mjs';
import {groupRecruitmentPlan,recruitGroup} from './team-group-recruitment.mjs';

// Compute only the current task's policy intersection, never a tool grant.
function employeeOverview(board,projectKey){
 const profiles=new Map((board.roleProfiles??[]).map(p=>[p.role,p]));
 const grants=new Map((board.capabilityGrants??[]).map(g=>[g.kind+'|'+g.subject,g.capabilities]));
 const details=Object.create(null),permissions=Object.create(null);
 for(const m of board.members){
  const profile=profiles.get(m.role);
  if(board.projectType==='development'&&!Object.hasOwn(details,m.role)){
   const info=builtinRoleDetails(m.role);
   if(info)details[m.role]={...info,customized:!!profile&&profile.responsibilities!==defaultTeamRoleProfile('development',m.role).responsibilities};
  }
  if(m.state!=='working'||!m.task_id||!Number.isSafeInteger(m.generation))continue;
  permissions[m.id]=resolveRoleCapabilities({profile,role:m.role,projectKey,
   projectAllowed:grants.get('project|'+projectKey),taskAllowed:grants.get('task|'+m.task_id),
   sessionAllowed:grants.get('session|'+m.id+':'+m.generation)});
 }
 return {roleDetails:details,taskPermissions:permissions};
}

// Transport must authenticate the operator independently of request content.
export function createTeamOperator({service,authorize,projectLabels=new Map(),talentCatalog,authorizeTalent,authorizeProjectSetup,ceoWorkbench}={}){
 if(!service||typeof authorize!=='function')throw new Error('operator_dependencies_required');
 async function executeAction(principal,request){
  if(!request||typeof request!=='object'||Array.isArray(request))throw new Error('invalid_operator_request');
  const {projectKey,action}=request;
  if(['talentCatalog','saveTalent','teamTemplates','saveTeamTemplate'].includes(action)){
   const fields=['talentCatalog','teamTemplates'].includes(action)?['action']:['action','template'];
   if(Object.keys(request).some(k=>!fields.includes(k)))throw Error('invalid_operator_action');
   if(!talentCatalog||typeof authorizeTalent!=='function'||await authorizeTalent(principal,{action})!==true)throw Error('operator_access_denied');
   if(action==='teamTemplates')return {templates:talentCatalog.listTeams()};
   if(action==='saveTeamTemplate')return talentCatalog.saveTeam(request.template);
   return action==='talentCatalog'?{templates:talentCatalog.list()}:talentCatalog.save(request.template);
  }
  if(action==='projectSetupOptions'||action==='createStandaloneProject'){
   const fields=action==='projectSetupOptions'?['action']:['action','project'];
   if(Object.keys(request).some(k=>!fields.includes(k)))throw Error('invalid_operator_action');
   if(typeof authorizeProjectSetup!=='function'||await authorizeProjectSetup(principal)!==true)
    throw Error('operator_access_denied');
   return action==='projectSetupOptions'?service.projectSetupOptions():service.createStandaloneProject(request.project);
  }
  if(action==='renamePilotProviderNode'){
   if(principal?.kind!=='local-console'||Object.keys(request).some(k=>!['action','nodeId','label'].includes(k))||
      await authorize(principal,{projectKey:'ai-team-lab',action})!==true)throw Error('provider_node_scope_denied');
   return service.renamePilotProviderNode('ai-team-lab',{nodeId:request.nodeId,label:request.label});
  }
  if(action==='providerNodeSignals'){
   if(principal?.kind!=='local-console'||Object.keys(request).some(k=>k!=='action'))throw Error('operator_access_denied');
   const ordered=[...await service.listProjects()].sort((a,b)=>Number(b.projectKey==='ai-team-lab')-Number(a.projectKey==='ai-team-lab'));
   for(const project of ordered)
    if(await authorize(principal,{projectKey:project.projectKey,action:'chatdockStatus'})===true)return service.readProviderNodeSignals(project.projectKey);
   throw Error('operator_access_denied');
  }
  if(action==='providerConnectionStatus'){
   if(Object.keys(request).some(k=>k!=='action'))throw Error('invalid_operator_action');
   const projects=await service.listProjects();
   // The global diagnostic card is explicitly using the Lab binding when
   // present and authorized, rather than reporting another project's session.
   const ordered=[...projects].sort((a,b)=>Number(b.projectKey==='ai-team-lab')-Number(a.projectKey==='ai-team-lab'));
   for(const project of ordered){
    if(await authorize(principal,{projectKey:project.projectKey,action:'chatdockStatus'})===true)
     return service.chatdockStatus(project.projectKey);
   }
   throw Error('operator_access_denied');
  }
  if(action==='listChatRegistry'){
   if(principal?.kind!=='local-console'||Object.keys(request).some(k=>k!=='action'))throw Error('operator_access_denied');
   const projects=[];
   for(const p of await service.listProjects()){
    if(await authorize(principal,{projectKey:p.projectKey,action:'readEmployeeChatRegistry'})!==true)continue;
    const rows=await service.listRegisteredEmployeeChats(p.projectKey);
    if(rows.length)projects.push({projectKey:p.projectKey,label:projectLabels.get(p.projectKey)??p.label??p.projectKey,rows});
   }
   return {projects,readOnly:true};
  }
  if(['ceoRunnerStatus','ceoWorkbenchList','ceoWorkbenchAdd','ceoWorkbenchUpdate','ceoWorkbenchHistory'].includes(action)){
   if(principal?.kind!=='local-console'||!ceoWorkbench)throw Error('operator_access_denied');
   const keys={ceoRunnerStatus:['action'],ceoWorkbenchList:['action'],ceoWorkbenchAdd:['action','row'],ceoWorkbenchUpdate:['action','id','expectedRevision','patch'],ceoWorkbenchHistory:['action','id']}[action];
   if(Object.keys(request).length!==keys.length||!keys.every(k=>Object.hasOwn(request,k)))throw Error('invalid_operator_action');
   if(action==='ceoRunnerStatus')return {runnerActivity:ceoWorkbench.runner.observation(),observedAt:Date.now()};
   if(action==='ceoWorkbenchList')return ceoWorkbench.list();
   if(action==='ceoWorkbenchAdd')return ceoWorkbench.add(request.row);
   if(action==='ceoWorkbenchHistory')return ceoWorkbench.history(request.id);
   return ceoWorkbench.update({id:request.id,expectedRevision:request.expectedRevision,patch:request.patch});
  }
  if(action==='secretaryDashboard'){
   if(principal?.kind!=='local-console'||Object.keys(request).some(k=>k!=='action'))throw Error('operator_access_denied');
   const projects=[];
   for(const p of await service.listProjects()){
    if(await authorize(principal,{projectKey:p.projectKey,action:'secretaryList'})!==true)continue;
    try{const {rows,settings,incidents}=await service.secretaryList(p.projectKey);projects.push({projectKey:p.projectKey,label:projectLabels.get(p.projectKey)??p.label??p.projectKey,rows,...(settings?{settings}: {}),...(incidents?{incidents}:{})});}
    catch{projects.push({projectKey:p.projectKey,label:projectLabels.get(p.projectKey)??p.label??p.projectKey,unavailable:true,rows:[]});}
   }
   return {projects,observedAt:Date.now()};
  }
  if(action==='dashboard'){
   if(Object.keys(request).some(k=>k!=='action'))throw Error('invalid_operator_action');
   const projects=await service.listProjects();const rows=[];
   for(const p of projects){if(await authorize(principal,{projectKey:p.projectKey,action:'board'})!==true)continue;
    try{const b=await service.board(p.projectKey);rows.push({...p,assistantAvailable:await authorize(principal,{projectKey:p.projectKey,action:'secretarySettings'})===true,projectGit:b.projectGit??null,projectWorkState:b.projectWorkState??null,label:projectLabels.get(p.projectKey)??p.label??p.projectKey,attention:{proposals:b.productAttention?.proposals.length??0,acceptance:b.productAttention?.acceptance.length??0,reportWork:b.productAttention?.reportWork.length??0,productBlocked:b.productAttention?.blocked.length??0,recovery:(b.recoveryRequired??[]).length,staffing:(b.staffingRequests??[]).filter(r=>r.state==='pending').length,enrollment:b.leaderEnrollmentInbox?.length??0},members:b.members.map(m=>({name:m.name,role:m.role,state:m.state})),tasks:b.tasks.map(t=>({title:t.title,state:t.state})),scheduler:b.scheduler??null});}catch{rows.push({...p,label:projectLabels.get(p.projectKey)??p.label??p.projectKey,unavailable:true});}}
   return {projects:rows,projectSetupEnabled:typeof authorizeProjectSetup==='function'&&await authorizeProjectSetup(principal)===true,observedAt:Date.now()};
  }
  if(typeof projectKey!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(projectKey))throw new Error('invalid_project');
  const fields={roleMergePreview:['keepId','sourceIds'],roleMergeStatus:[],prepareRoleMerge:['keepId','sourceIds','previewDigest','summary','documents','confirm'],sendRoleMerge:['id','packageDigest','recipient','confirm'],finishRoleMerge:['id','packageDigest','confirm'],cancelRoleMerge:['id','packageDigest','confirm'],getProjectWorkState:[],setProjectWorkState:['expectedRevision','desired'],startLeadSuccession:['retryOf','memberId','expectedGeneration','leadId','leadGeneration','taskId','taskRevision','reason','confirm','note'],secretarySubmit:['request'],secretaryList:[],secretarySettings:[],updateSecretarySettings:['expectedRevision','teamEnabled','mcpEnabled'],secretaryStatus:['id'],secretaryReview:['id','expectedRevision','requestDigest','approve'],secretaryAccept:['id','expectedRevision','evidenceDigest'],employeeOrdinaryProfileOptions:['memberId','expectedGeneration'],saveEmployeeOrdinaryProfile:['memberId','expectedGeneration','profileId','expectedRevision'],employeeProviderNodeOptions:['memberId','expectedGeneration'],saveEmployeeProviderNode:['memberId','expectedGeneration','nodeId','expectedRevision','workChatEnabled'],readProviderNodeBindingHealth:[],readEmployeeChatRegistry:['memberId','expectedGeneration'],readEmployeeBindingHealth:[],openclawExecutionStatus:[],bootstrapManagedLeader:[],registerScreenshotEvidence:['taskId','taskRevision','messageId','fileName'],prepareScreenshotReview:['artifactId'],decideScreenshotReview:['artifactId','reviewId','expectedDigest','decision'],stageSignedChatHandoff:['memberId','expectedGeneration','expectedDigest','packageDigest','targetUrl','signoffId','confirm'],inspectChatHandoffSwitch:['memberId','expectedGeneration','expectedDigest','packageDigest','targetUrl','signoffId'],prepareChatHandoffSignoff:['memberId','expectedGeneration','expectedDigest','packageDigest','targetUrl'],verifyChatHandoffSignoff:['memberId','expectedGeneration','expectedDigest','packageDigest','targetUrl','signoffId'],readChatHandoffPackage:['memberId','expectedGeneration','expectedDigest'],confirmChatRecoveryReview:['memberId','expectedGeneration','expectedDigest'],sendOwnerWorkChatAttachments:['memberId','expectedGeneration','messageId','body','attachments'],listOwnerWorkChat:['memberId','expectedGeneration'],sendOwnerWorkChat:['memberId','expectedGeneration','messageId','body'],
   reconcileOwnerWorkChat:['memberId','expectedGeneration','messageId','observeCompleted','reviewUnverified'],promoteOwnerWorkChatToRequest:['memberId','expectedGeneration','messageId'],listProjectDocuments:[],readProjectDocument:['path','expectedCommit'],sendOwnerLeadProposal:['id','expectedRevision'],reconcileOwnerLeadProposal:['id','expectedRevision','operationId'],reviewOwnerLeadProposal:['id','expectedRevision','operationId','replyDigest','documentPath','documentCommit','confirm'],answerOwnerLeadClarification:['id','expectedRevision','body'],listProductSkillDrafts:[],importProductSkillDrafts:[],prepareGameProductRole:['confirm'],beginAutonomousDelivery:['id','requestRevision','version','phaseId','targetId','baseCommit','confirm'],readAutonomousDelivery:['id'],stageFinalizedTaskPlan:['id','requestRevision','version'],releaseFinalizedTaskPlan:['id','requestRevision','version','confirm','phaseId'],inspectTaskCheckpoint:['id','expectedRevision','reason','priorCommit'],sendLeadPlanFinalization:['id','requestRevision','version'],reconcileLeadPlanFinalization:['id','requestRevision','version','operationId'],reviewObservedLeadRevision:['id','requestRevision','version','operationId','confirm'],reviewObservedLeadRevisionDraft:['id','requestRevision','expectedVersion','operationId','confirm'],sendLeadPlanDraft:['id','requestRevision','expectedVersion'],reconcileLeadPlanDraft:['id','requestRevision','operationId','expectedVersion'],sendPlanInvitation:['id','requestRevision','version','memberId'],reconcilePlanInvitation:['id','requestRevision','version','memberId','invitationId'],listPlanRooms:[],readPlanRoom:['id','requestRevision'],postPlanRoom:['id','requestRevision','version','messageId','body'],decideProductReport:['id','expectedRevision','approve'],reconcileLeaderResponse:['id','receipt'],activateProductRequest:['id','expectedRevision'],submitProductRequest:['body','requestId'],decideProductRequest:['id','expectedRevision','approve'],chatdockStatus:[],listChatDockProfiles:[],inspectEmployeeChat:['chatId','accountId'],getChatProject:[],registerChatProject:['project'],prepareEmployeeChat:['memberId','url','expectedGeneration'],standaloneChatProjectOptions:[],linkStandaloneChatProject:['providerProjectId'],provisionStandaloneChatProject:[],listEmployeeChats:[],listEmployeeChatCreations:[],reconcileEmployeeChatCreation:['requestId'],prepareCreatedEmployeeChat:['requestId'],provisionApprovedStaffing:['id'],decideStaffing:['id','approve'],reconcileResponse:['id','receipt'],reconcileMessageResponse:['id','receipt'],setDirectSuperior:['subordinate','superior'],addReportingRelationship:['relationship'],removeReportingRelationship:['relationship'],saveCapabilityGrant:['grant'],readSkillVersion:['id','version'],registerSkill:['id','version','content'],approveSkill:['id','version'],saveRoleProfile:['role','profile'],saveRoleSkills:['role','expectedRevision','skillIds'],registerProjectType:['type'],registerRole:['role','label'],listBehavior:['before','category'],refreshEnrollmentIncidents:[],board:[],start:[],stop:[],tick:[],reconcile:['dispatchId','receipt'],recruitTeam:['templateId','revision','operationId','talentRevisions'],previewTeamRecruitment:['templateId','revision'],recruitTalent:['role','revision','name','provisionId'],advanceEmployeeChatEnrollment:['requestId'],createEmployeeChat:['memberId','expectedGeneration','continueEnrollment','profileId'],retryUnsubmittedEmployeeChat:['requestId','confirm','replacementNodeId','continueEnrollment'],lostEmployeeChatNodeOptions:['memberId','expectedGeneration'],prepareLostEmployeeChatReplacement:['memberId','expectedGeneration','confirm','useDefaultProvider','replacementNodeId'],prepareEmployeeChatReplacement:['memberId','expectedGeneration'],initializeEmployeeChat:['memberId','chatId','expectedGeneration'],reconcileEmployeeInitialization:['memberId','generation'],retryUnsubmittedEmployeeInitialization:['memberId','generation','expectedOperationId','confirm'],retireMember:['memberId','expectedGeneration'],createMember:['name','role'],createTask:['task'],bindMember:['memberId','sessionKey','expectedGeneration']};
  if(!Object.hasOwn(fields,action)||Object.keys(request).some(k=>!['projectKey','action',...fields[action]].includes(k)))throw new Error('invalid_operator_action');
  if(await authorize(principal,{projectKey,action})!==true)throw new Error('operator_access_denied');
  if(['roleMergePreview','roleMergeStatus','prepareRoleMerge','sendRoleMerge','finishRoleMerge','cancelRoleMerge'].includes(action)){if(principal?.kind!=='local-console')throw Error('operator_access_denied');const {action:_,projectKey:__,...args}=request;return service[action](projectKey,args);}
  if(action==='getProjectWorkState')return service.getProjectWorkState(projectKey);
  if(action==='setProjectWorkState'){if(principal?.kind!=='local-console')throw Error('operator_access_denied');return service.setProjectWorkState(projectKey,{expectedRevision:request.expectedRevision,desired:request.desired});}
  service.assertProjectActionAllowed?.(projectKey,action);
  if(service.isArchivedValidationAction?.({projectKey,action,id:request.id}))throw new Error('validation_record_archived');
  // Owner authorization above is mandatory; no caller-supplied worker or
  // employee identity, no claim/report endpoint on this HTTP surface.
  if(action==='secretarySubmit')return service.secretarySubmit(projectKey,request.request);
  if(action==='secretaryList')return service.secretaryList(projectKey);
  if(action==='secretarySettings')return service.secretarySettings(projectKey);
  if(action==='updateSecretarySettings')return service.updateSecretarySettings(projectKey,{expectedRevision:request.expectedRevision,teamEnabled:request.teamEnabled,mcpEnabled:request.mcpEnabled});
  if(action==='secretaryStatus')return service.secretaryStatus(projectKey,request.id);
  if(action==='secretaryReview')return service.secretaryReview(projectKey,request.id,{expectedRevision:request.expectedRevision,requestDigest:request.requestDigest,approve:request.approve});
  if(action==='secretaryAccept')return service.secretaryAccept(projectKey,request.id,{expectedRevision:request.expectedRevision,evidenceDigest:request.evidenceDigest});


  if(['prepareChatHandoffSignoff','verifyChatHandoffSignoff','inspectChatHandoffSwitch','stageSignedChatHandoff'].includes(action)){
   if(principal?.kind!=='local-console'||!(/^[A-Za-z0-9_-]{1,128}$/.test(request.memberId??''))||
    !Number.isSafeInteger(request.expectedGeneration)||request.expectedGeneration<1||
    !(/^[a-f0-9]{64}$/.test(request.expectedDigest??''))||!(/^[a-f0-9]{64}$/.test(request.packageDigest??''))||
    typeof request.targetUrl!=='string'||request.targetUrl.length>2048||
    action!=='prepareChatHandoffSignoff'&&!(/^[a-f0-9-]{36}$/.test(request.signoffId??''))||action==='stageSignedChatHandoff'&&request.confirm!==true)throw Error('invalid_chat_handoff_signoff');
   return service[action](projectKey,request);
  }
  if(['readChatHandoffPackage','confirmChatRecoveryReview'].includes(action)){
   if(principal?.kind!=='local-console'||typeof request.memberId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(request.memberId)||
    !Number.isSafeInteger(request.expectedGeneration)||!(/^[a-f0-9]{64}$/.test(request.expectedDigest??'')))throw Error('invalid_chat_recovery_review');
   return service[action](projectKey,request);
  }
  if(action==='sendOwnerWorkChatAttachments'){
   if(principal?.kind!=='local-console'||principal?.channel!=='owner-dm-attachments')throw Error('operator_access_denied');
   return service.sendOwnerWorkChatAttachments(projectKey,{memberId:request.memberId,expectedGeneration:request.expectedGeneration,
    messageId:request.messageId,body:request.body,attachments:request.attachments});
  }
  if(['listOwnerWorkChat','sendOwnerWorkChat','reconcileOwnerWorkChat','promoteOwnerWorkChatToRequest'].includes(action))
   return service[action](projectKey,{memberId:request.memberId,expectedGeneration:request.expectedGeneration,messageId:request.messageId,body:request.body,...(action==='reconcileOwnerWorkChat'&&principal?.kind==='local-console'&&request.observeCompleted===true?{observeCompleted:true}:{}),...(action==='reconcileOwnerWorkChat'&&principal?.kind==='local-console'&&request.reviewUnverified===true?{reviewUnverified:true}:{})});
  if(action==='listProjectDocuments')return service.listProjectDocuments(projectKey);
  if(action==='readSkillVersion')return service.readSkillVersion(projectKey,{id:request.id,version:request.version});
  if(action==='readProjectDocument')return service.readProjectDocument(projectKey,{path:request.path,expectedCommit:request.expectedCommit});

  if(['prepareScreenshotReview','decideScreenshotReview','registerScreenshotEvidence'].includes(action)){const {action:_,projectKey:__,...args}=request;return service[action](projectKey,args,principal);}
  if(action==='reviewOwnerLeadProposal'){if(principal?.kind!=='local-console'||request.confirm!==true)throw Error('owner_observed_proposal_denied');const {action:_,projectKey:__,...args}=request;return service.reviewOwnerLeadProposal(projectKey,args);}
  if(['sendOwnerLeadProposal','reconcileOwnerLeadProposal','answerOwnerLeadClarification'].includes(action))
   return service[action](projectKey,{id:request.id,expectedRevision:request.expectedRevision,operationId:request.operationId,body:request.body});
  if(action==='beginAutonomousDelivery')
   return service.beginAutonomousDelivery(projectKey,{id:request.id,requestRevision:request.requestRevision,
    version:request.version,phaseId:request.phaseId,targetId:request.targetId,baseCommit:request.baseCommit,confirm:request.confirm});
  if(action==='readAutonomousDelivery')return service.readAutonomousDelivery(projectKey,request.id);
  if(action==='reviewObservedLeadRevision'){if(principal?.kind!=='local-console'||request.confirm!==true)throw Error('operator_access_denied');return service.reviewObservedLeadRevision(projectKey,{id:request.id,requestRevision:request.requestRevision,version:request.version,operationId:request.operationId,confirm:request.confirm});}
  if(action==='sendLeadPlanFinalization'||action==='reconcileLeadPlanFinalization')
   return service[action](projectKey,{id:request.id,requestRevision:request.requestRevision,version:request.version,operationId:request.operationId});
  if(action==='reviewObservedLeadRevisionDraft'){if(principal?.kind!=='local-console'||request.confirm!==true)throw Error('operator_access_denied');return service.reviewObservedLeadRevisionDraft(projectKey,{id:request.id,requestRevision:request.requestRevision,expectedVersion:request.expectedVersion,operationId:request.operationId,confirm:request.confirm});}
  if(action==='sendLeadPlanDraft'||action==='reconcileLeadPlanDraft')
   return service[action](projectKey,{id:request.id,requestRevision:request.requestRevision,operationId:request.operationId,expectedVersion:request.expectedVersion});
  if(action==='sendPlanInvitation'||action==='reconcilePlanInvitation')
   return service[action](projectKey,{id:request.id,requestRevision:request.requestRevision,version:request.version,
    memberId:request.memberId,invitationId:request.invitationId});
  if(action==='stageFinalizedTaskPlan'||action==='releaseFinalizedTaskPlan')
   return service[action](projectKey,{id:request.id,requestRevision:request.requestRevision,version:request.version,confirm:request.confirm,phaseId:request.phaseId});
  if(action==='inspectTaskCheckpoint')return service.inspectTaskCheckpoint(projectKey,{id:request.id,expectedRevision:request.expectedRevision,reason:request.reason,priorCommit:request.priorCommit});
  if(action==='listPlanRooms')return service.listPlanRooms(projectKey);
  if(action==='readPlanRoom')return service.readPlanRoom(projectKey,{id:request.id,requestRevision:request.requestRevision});
  if(action==='postPlanRoom')return service.postPlanRoom(projectKey,{id:request.id,requestRevision:request.requestRevision,
   version:request.version,messageId:request.messageId,body:request.body});
  if(action==='listBehavior')return service.listBehavior(projectKey,{before:request.before,category:request.category});
  if(action==='refreshEnrollmentIncidents')return service.refreshEnrollmentIncidents(projectKey);
  if(['employeeProviderNodeOptions','saveEmployeeProviderNode','employeeOrdinaryProfileOptions','saveEmployeeOrdinaryProfile'].includes(action)){
   if(principal?.kind!=='local-console')throw Error('provider_node_scope_denied');
   const {projectKey:p,action:_,...args}=request;
   return service[action](p,args);
  }
  if(action==='readEmployeeChatRegistry'){if(principal?.kind!=='local-console')throw Error('operator_access_denied');return service.readEmployeeChatRegistry(projectKey,{memberId:request.memberId,expectedGeneration:request.expectedGeneration});}
  if(action==='readProviderNodeBindingHealth'){if(principal?.kind!=='local-console')throw Error('operator_access_denied');return service.readProviderNodeBindingHealth(projectKey);}
  if(action==='readEmployeeBindingHealth')return service.readEmployeeBindingHealth(projectKey);
  if(action==='board'){
   const b=await service.board(projectKey);
   const chats=typeof service.listEmployeeChats==='function'?await service.listEmployeeChats(projectKey):[];
   const mapping=typeof service.getChatProject==='function'?await service.getChatProject(projectKey):null;
   const providerId=mapping?.providerProjectId;
   const lead=b.members.find(m=>m.role==='lead'&&m.state!=='retired');
   const controls=Object.fromEntries(await Promise.all(['setProjectWorkState','startLeadSuccession','start','stop','tick','saveCapabilityGrant','saveRoleProfile','registerSkill','approveSkill','setDirectSuperior'].map(async key=>[key,await authorize(principal,{projectKey,action:key})===true])));
   const employeeScreenshotReviews=typeof service.listScreenshotReviews==='function'?await service.listScreenshotReviews(projectKey,principal):[];
   const screenshotEvidenceRegistrationEnabled=typeof service.screenshotEvidenceRegistrationAvailable==='function'&&await service.screenshotEvidenceRegistrationAvailable(projectKey,principal);
   return {...b,...employeeOverview(b,projectKey),operatorControls:controls,screenshotEvidenceRegistrationEnabled,employeeScreenshotReviews,projectChatBinding:mapping??null,members:b.members.map(member=>projectMemberEnrollment({member,chats,providerId,creations:b.chatCreations,
    onboarding:b.onboarding,lanes:b.responseLanes,leadOwnerId:lead?.id})),workspaces:b.workspaces.map(({path,...w})=>w)};
  }
  if(action==='decideProductReport')return service.decideProductReport(projectKey,request.id,{expectedRevision:request.expectedRevision,approve:request.approve});
  if(action==='activateProductRequest')return service.activateProductRequest(projectKey,request.id,request.expectedRevision);
  if(action==='submitProductRequest')return service.submitProductRequest(projectKey,request.body,request.requestId??null);
  if(action==='decideProductRequest')return service.decideProductRequest(projectKey,request.id,{expectedRevision:request.expectedRevision,approve:request.approve});
  if(action==='standaloneChatProjectOptions')return service.standaloneChatProjectOptions(projectKey);
  if(action==='provisionStandaloneChatProject')return service.provisionStandaloneChatProject(projectKey);
  if(action==='linkStandaloneChatProject')return service.linkStandaloneChatProject(projectKey,request.providerProjectId);
  if(action==='getChatProject')return {mapping:await service.getChatProject(projectKey)};
  if(action==='registerChatProject'){
   const p=request.project;
   if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['alias','providerProjectId','providerProjectName','projectName'].includes(k)))throw Error('invalid_chat_project');
   return service.registerChatProject(projectKey,p);
  }
  if(action==='listChatDockProfiles')return service.listChatDockProfiles(projectKey);
  if(action==='inspectEmployeeChat')return service.inspectEmployeeChat(projectKey,{chatId:request.chatId,accountId:request.accountId});
  if(action==='prepareEmployeeChat')return service.prepareEmployeeChat(projectKey,{memberId:request.memberId,url:request.url,expectedGeneration:request.expectedGeneration});
  if(action==='listEmployeeChatCreations')return service.listEmployeeChatCreations(projectKey);
  if(['reconcileEmployeeChatCreation','prepareCreatedEmployeeChat','advanceEmployeeChatEnrollment'].includes(action)){if(typeof request.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(request.requestId))throw Error('invalid_creation_request');return service[action](projectKey,request.requestId);}
  if(action==='listEmployeeChats')return service.listEmployeeChats(projectKey);
  if(action==='provisionApprovedStaffing'){if(typeof request.id!=='string'||!/^[0-9a-f-]{36}$/.test(request.id))throw Error('invalid_staffing_request');return service.provisionApprovedStaffing(projectKey,request.id);}
  if(action==='decideStaffing'){if(typeof request.id!=='string'||typeof request.approve!=='boolean')throw Error('invalid_staffing_decision');return service.decideStaffing(projectKey,{id:request.id,approve:request.approve});}
  if(action==='reconcileResponse'||action==='reconcileMessageResponse'||action==='reconcileLeaderResponse'){if(typeof request.id!=='string'||!request.receipt||typeof request.receipt!=='object'||Array.isArray(request.receipt)||JSON.stringify(request.receipt).length>16384)throw Error('invalid_recovery_receipt');return service[action](projectKey,request.id,request.receipt);}
  if(action==='setDirectSuperior')return service.setDirectSuperior(projectKey,{subordinate:request.subordinate,superior:request.superior});
  if(action==='addReportingRelationship'||action==='removeReportingRelationship')return service[action](projectKey,request.relationship);
  if(action==='saveCapabilityGrant')return service.saveCapabilityGrant(projectKey,request.grant);
  if(action==='prepareGameProductRole')return service.prepareGameProductRole(projectKey,{confirm:request.confirm});
  if(action==='listProductSkillDrafts'||action==='importProductSkillDrafts')return service[action](projectKey);
  if(action==='registerSkill')return service.registerSkill(projectKey,{id:request.id,version:request.version,content:request.content});
  if(action==='approveSkill')return service.approveSkill(projectKey,{id:request.id,version:request.version});
  if(action==='saveRoleSkills')return service.saveRoleSkills(projectKey,{role:request.role,expectedRevision:request.expectedRevision,skillIds:request.skillIds});
  if(action==='saveRoleProfile')return service.saveRoleProfile(projectKey,request.role,request.profile);
  if(action==='registerProjectType')return service.registerProjectType(projectKey,request.type);
  if(action==='registerRole')return service.registerRole(projectKey,{role:request.role,label:request.label});
  if(action==='openclawExecutionStatus')return service.openclawExecutionStatus(projectKey);
  if(action==='startLeadSuccession'){
   if(principal?.kind!=='local-console'||!authorizeTalent||await authorizeTalent(principal,{action:'talentCatalog'})!==true)
    throw Error('operator_access_denied');
   for(const permission of ['recruitTalent','createEmployeeChat','advanceEmployeeChatEnrollment','sendOwnerWorkChat','reconcileOwnerWorkChat'])
    if(await authorize(principal,{projectKey,action:permission})!==true)throw Error('operator_access_denied');
   const {projectKey:p,action:_,...input}=request;
   return service.startLeadSuccession(p,input);
  }
  if(action==='bootstrapManagedLeader')return service.bootstrapManagedLeader(projectKey);
  if(action==='recruitTeam'){
   if(!talentCatalog||typeof authorizeTalent!=='function'||await authorizeTalent(principal,{action:'teamTemplates'})!==true)throw Error('operator_access_denied');
   for(const permission of ['recruitTalent','setDirectSuperior'])if(await authorize(principal,{projectKey,action:permission})!==true)throw Error('operator_access_denied');
   const template=talentCatalog.getTeam(request.templateId);
   if(!template||template.revision!==request.revision)throw Error('stale_team_template');
   const plan=groupRecruitmentPlan({projectKey,template,operationId:request.operationId,talentCatalog});
   if(!request.talentRevisions||typeof request.talentRevisions!=='object'||Array.isArray(request.talentRevisions)||plan.some(s=>!Object.hasOwn(request.talentRevisions,s.id)||request.talentRevisions[s.id]!==s.talent.revision))throw Error('stale_talent_template');
   for(const slot of plan)assertRecruitableRole(slot.talent.role);
   return recruitGroup({projectKey,plan,service});
  }
  if(action==='previewTeamRecruitment'){
   if(!talentCatalog||typeof authorizeTalent!=='function'||await authorizeTalent(principal,{action:'teamTemplates'})!==true)throw Error('operator_access_denied');
   const template=talentCatalog.getTeam(request.templateId);
   if(!template||template.revision!==request.revision)throw Error('stale_team_template');
   const b=await service.board(projectKey);
   const available=Math.max(0,b.staffingCapacity.max-b.staffingCapacity.reserved-b.members.length);
   const slots=template.slots.map(s=>({...s,talentRevision:talentCatalog.get(s.role)?.revision??null}));
   const blockers=[];
   if(b.members.length)blockers.push('existing_team_requires_supplement');
   if(slots.length>available)blockers.push('staffing_capacity_exceeded');
   if(slots.some(s=>isConsultationOnlyRole(s.role)))blockers.push('product_role_consultation_only');
   if(slots.some(s=>s.talentRevision===null))blockers.push('talent_template_missing');
   return {templateId:template.id,revision:template.revision,slots,available,blockers,ready:blockers.length===0};
  }
  if(action==='recruitTalent'){
   if(!talentCatalog||typeof authorizeTalent!=='function'||await authorizeTalent(principal,{action:'talentCatalog'})!==true)throw Error('operator_access_denied');
   if(typeof request.provisionId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(request.provisionId))throw Error('invalid_provision_id');
   if(typeof request.role!=='string'||!/^[a-z][a-z0-9_-]{0,63}$/.test(request.role))throw Error('invalid_talent_template');
   const template=talentCatalog.get(request.role);
   if(!template||template.revision!==request.revision)throw Error('stale_talent_template');
   return service.recruitTalent(projectKey,{template,name:request.name,provisionId:request.provisionId});
  }
  if(action==='createEmployeeChat'||action==='prepareEmployeeChatReplacement'){
   if(typeof request.memberId!=='string'||!Number.isSafeInteger(request.expectedGeneration))throw Error('invalid_employee_chat_scope');
   if(request.profileId!==undefined&&(action!=='createEmployeeChat'||principal?.kind!=='local-console'||typeof request.profileId!=='string'||!/^[a-f0-9]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(request.profileId)))throw Error('ordinary_creation_profile_scope_denied');
   return service[action](projectKey,{memberId:request.memberId,expectedGeneration:request.expectedGeneration,...(action==='createEmployeeChat'&&principal?.kind==='local-console'&&request.continueEnrollment===true?{continueEnrollment:true}:{}),...(request.profileId!==undefined?{profileId:request.profileId}:{})});
  }
  if(action==='retryUnsubmittedEmployeeChat'){
   if(principal?.kind!=='local-console'||request.confirm!==true)throw Error('creation_retry_confirmation_required');
   return service.retryUnsubmittedEmployeeChat(projectKey,request);
  }
  if(action==='lostEmployeeChatNodeOptions'){
   if(principal?.kind!=='local-console'||typeof request.memberId!=='string'||!Number.isSafeInteger(request.expectedGeneration)||request.expectedGeneration<1)throw Error('provider_node_scope_denied');
   return service.lostEmployeeChatNodeOptions(projectKey,request);
  }
  if(action==='prepareLostEmployeeChatReplacement'){
   if(principal?.kind!=='local-console'||request.confirm!==true||typeof request.memberId!=='string'||!Number.isSafeInteger(request.expectedGeneration)||request.expectedGeneration<1)throw Error('lost_employee_chat_confirmation_required');
   return service.prepareLostEmployeeChatReplacement(projectKey,request);
  }
  if(action==='initializeEmployeeChat'){
   if(typeof request.memberId!=='string'||typeof request.chatId!=='string'||!Number.isSafeInteger(request.expectedGeneration))throw Error('invalid_employee_initialization');
   return service.initializeEmployeeChat(projectKey,{memberId:request.memberId,chatId:request.chatId,expectedGeneration:request.expectedGeneration});
  }
  if(action==='retryUnsubmittedEmployeeInitialization'){
   if(principal?.kind!=='local-console'||request.confirm!==true||typeof request.memberId!=='string'||!Number.isSafeInteger(request.generation)||request.generation<1||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/).test(request.expectedOperationId??''))throw Error('invalid_onboarding_retry');
   return service.retryUnsubmittedEmployeeInitialization(projectKey,{memberId:request.memberId,generation:request.generation,expectedOperationId:request.expectedOperationId});
  }
  if(action==='reconcileEmployeeInitialization'){
   if(typeof request.memberId!=='string'||!Number.isSafeInteger(request.generation))throw Error('invalid_employee_initialization');
   return service.reconcileEmployeeInitialization(projectKey,{memberId:request.memberId,generation:request.generation});
  }
  if(action==='retireMember'){if(typeof request.memberId!=='string'||!Number.isSafeInteger(request.expectedGeneration))throw Error('invalid_retirement');return service.retireMember(projectKey,{memberId:request.memberId,expectedGeneration:request.expectedGeneration});}
  if(action==='createMember')return service.createMember(projectKey,{name:request.name,role:request.role});
  if(action==='bindMember')return service.bindMember(projectKey,{memberId:request.memberId,sessionKey:request.sessionKey,expectedGeneration:request.expectedGeneration});
  if(action==='createTask')return service.createTask(projectKey,request.task);
  if(action==='reconcile'){
   if(typeof request.dispatchId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(request.dispatchId)||!request.receipt||typeof request.receipt!=='object'||Array.isArray(request.receipt)||JSON.stringify(request.receipt).length>16384)throw new Error('invalid_recovery_receipt');
   return service.reconcileAcknowledgment(projectKey,request.dispatchId,request.receipt);
  }
  return await service[action](projectKey)??{ok:true};
 }
 return withOperatorBehavior(service,executeAction);
}
