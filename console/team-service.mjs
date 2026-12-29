import {createTeamOrdinaryChromeCreation} from './team-ordinary-chrome-creation.mjs';
import {createOrdinaryProviderHealth} from './team-ordinary-provider-health.mjs';
import {createIncidentNodeObserver} from './team-incident-node-observer.mjs';
import {createIncidentLocalReceiptReader} from './team-incident-local-receipts.mjs';
import {readHostMetrics} from './team-host-metrics.mjs';
import {createOrdinaryChromeOnboardingTransport} from './team-ordinary-chrome-onboarding.mjs';
import {createOrdinaryChromeInitialTask,ordinaryInitialTaskProviderKey} from './team-ordinary-chrome-initial-task.mjs';
import {openOrdinaryChromeSelection} from './team-ordinary-chrome-selection.mjs';
import {createOrdinaryChromeEmployeeRoute} from './team-ordinary-chrome-employee-route.mjs';
import {createHash} from 'node:crypto';
import {openSecretaryIncidents,createSecretaryIncidentWatch} from './team-secretary-incident-watch.mjs';
import {openTeamSecretaryIngress,writeSecretaryWorkerGrant} from './team-secretary-ingress.mjs';
import {projectBrowserBindingRows} from './team-browser-binding-display.mjs';
import {boundEmployeeModelEvidence} from './team-chatdock-verification.mjs';
import {createLabProviderWorkChatRoute} from "./team-lab-provider-workchat-route.mjs";
import {openProviderNodeLeases} from "./team-provider-node-leases.mjs";
import {openProviderNodeSelection} from "./team-provider-node-selection.mjs";
import {openLeadSuccessions,createLeadSuccession} from './team-lead-succession.mjs';
import {createSignedChatSwitch} from './team-signed-chat-switch.mjs';
import {assessChatSwitchReadiness,replacementTargetGeneration} from './team-chat-switch-readiness.mjs';
import {parseChatGPTSessionUrl} from './team-chat-url.mjs';
import {verifyChatDockMembership,inspectProviderActivity} from './team-chatdock-verification.mjs';
import {openChatHandoffAcks,createChatHandoffSignoff} from './team-chat-handoff-ack.mjs';
import {assembleChatHandoff} from './team-chat-handoff-package.mjs';
import {buildChatRecovery,openChatRecoveryReviews} from './team-chat-recovery.mjs';
import {updateRoleSkills} from './team-role-skill-policy.mjs';
import {teamProviderDiagnosticView} from './team-provider-diagnostic-view.mjs';
import {createValidationArchive,isArchivedValidationAction} from './team-validation-archive.mjs';
import {createOwnerWorkChat,openOwnerWorkChat} from './team-owner-work-chat.mjs';
import {createTeamProjectDocuments} from './team-project-documents.mjs';
import {validateProjectSetupInput} from './team-project-setup.mjs';
import {createChatDockEnrollmentTransport} from './team-chatdock-enrollment-transport.mjs';
import {createTeamSessionCreation} from './team-session-creation.mjs';
import {createTeamCreationRecovery,verifiedCreationNotSubmitted} from './team-creation-recovery.mjs';
import {createTeamCreationEnrollment} from './team-creation-enrollment.mjs';
import {openTeamCreationStore} from './team-creation-store.mjs';
import {openTeamEnrollmentIncidents} from './team-enrollment-incidents.mjs';
import {projectMemberEnrollment} from './team-enrollment-status.mjs';
import {inspectEnrollmentReadiness} from './team-enrollment-readiness.mjs';
import {employeeDevelopmentPolicy} from './team-development-policy.mjs';
import {productAttention} from './team-product-attention.mjs';
import {openProductReports} from './team-product-reports.mjs';
import {productProgress} from './team-product-progress.mjs';
import {createLeaderDelivery} from './team-leader-delivery.mjs';
import {createLeaderScheduler} from './team-leader-scheduler.mjs';
import {inspectLeaderQueue} from './team-leader-queue.mjs';
import {createLeadRoundWake} from './team-lead-round-wake.mjs';
import {createInitialTaskPoller} from './team-initial-task-poller.mjs';
import {initialTaskProviderKey} from './team-chatdock-initial-task.mjs';
import {createMessageResponsePoller} from './team-message-response-poller.mjs';
import {createTeamTaskContinuation} from './team-task-continuation.mjs';
import {createTeamTaskCheckpoint} from './team-task-checkpoint.mjs';
import {createTeamLeaderTools} from './team-leader-tools.mjs';
import {activateApprovedProductRequest} from './team-product-activation.mjs';
import {createLeadProviderFinalization} from './team-lead-provider-finalize.mjs';
import {openPlanDraftOperations} from './team-plan-draft-store.mjs';
import {createLeadProviderDraft} from './team-lead-provider-draft.mjs';
import {createPlanInvitationService} from './team-plan-invitation.mjs';
import {projectPlanExecution} from './team-plan-execution-view.mjs';
import {openTeamPlanReview} from './team-plan-review.mjs';
import {withTeamPlanTools} from './team-plan-tools.mjs';
import {openTeamProductRequests} from './team-product-requests.mjs';
import {openTeamChatRegistry} from './team-chat-registry.mjs';
import {createTeamChatEnrollment} from './team-chat-enrollment.mjs';
import {createTeamSessionBindingVerifier} from './team-session-binding-verifier.mjs';
import {createTeamRecipientVerifier} from './team-recipient-verifier.mjs';
import {inspectTeamReadiness} from './team-readiness.mjs';
import {openTeamOnboardingStore} from './team-onboarding-store.mjs';
import {createEnrollmentReadBudget} from './team-enrollment-read-budget.mjs';
import {createEnrollmentContinuation} from './team-enrollment-continuation.mjs';
import {createTeamEmployeeInitialization} from './team-employee-initialization.mjs';
import {createEmployeeBehaviorObserver} from './team-behavior-instrumentation.mjs';
import {openTeamBehaviorLog} from './team-behavior-log.mjs';
import {createTeamOnboarding} from './team-onboarding.mjs';
import {ensureDefaultTeamRoleProfile} from './team-default-roles.mjs';
import {createTeamStaffingProvision} from './team-staffing-provision.mjs';
import {openTeamWorkforceRequests} from './team-workforce-requests.mjs';
import {createTeamWaitEscalation} from './team-wait-escalation.mjs';
import {openTeamMessageWaits} from './team-message-waits.mjs';
import {createTeamMessageScheduler} from './team-message-scheduler.mjs';
import {createTeamMessageDelivery} from './team-message-delivery.mjs';
import {openEmployeeExecution} from './team-employee-execution.mjs';
import {createTeamTaskResponse} from './team-task-response.mjs';
import {openTeamOrganizationGraph} from './team-organization-graph.mjs';
import {openTeamMailbox} from './team-mailbox.mjs';
import {openTeamScreenshotTransfers} from './team-employee-screenshot-transfers.mjs';
import {openScreenshotApproval,createOwnerApprovedScreenshotResolver} from './team-screenshot-owner-approval.mjs';
import {createProjectScreenshotPilot,openPilotScreenshotEvidence} from './team-screenshot-project-pilot.mjs';
import {createEmployeeScreenshotTransport,employeeScreenshotTools,callEmployeeScreenshotTool} from './team-employee-screenshot-tools.mjs';
import {createTeamCommunicationTools} from './team-communication-tools.mjs';
import {createTeamSelfAwareness} from './team-self-awareness.mjs';
import {createTeamTransportBinding} from './team-transport-binding.mjs';
import {createTeamSessionVerifier} from './team-session-verifier.mjs';
import {createTeamDevelopmentRuntime} from './team-development-runtime.mjs';
import {openTeamCapabilityGrants} from './team-capability-grants.mjs';
import {createTeamCapabilityPolicy} from './team-capability-policy.mjs';
import {openTeamLogicalEnvironment} from './team-logical-environment.mjs';
import {openTeamSkillRegistry} from './team-skill-registry.mjs';
import {loadTeamRoleSkills} from './team-skill-loader.mjs';
import {openTeamRoleProfiles} from './team-role-profile.mjs';
import {openTeamProjectTypes} from './team-project-types.mjs';
import {mkdirSync,existsSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {openTeamMembers} from './team-members.mjs';
import {openProjectWorkState,newProjectWorkActions} from './team-project-work-state.mjs';
import {openRoleMerge,createTeamRoleMerge} from './team-role-merge.mjs';
import {openTeamTaskPlan} from './team-task-plan.mjs';
import {openTeamDispatchStore} from './team-dispatch-store.mjs';
import {openTeamEvents} from './team-events.mjs';
import {openTeamWorkspaces} from './team-workspaces.mjs';
import {openTeamReview} from './team-review.mjs';
import {createWorkspaceGit} from './team-workspace-git.mjs';
import {createTeamWorkspaceLease} from './team-workspace-lease.mjs';
import {createTeamMemberLease} from './team-member-lease.mjs';
import {createTeamDispatcher} from './team-dispatcher.mjs';
import {createTeamChatBridge} from './team-chat-bridge.mjs';
import {createTeamEventConsumer} from './team-event-consumer.mjs';
import {createTeamTaskEventHandlers} from './team-task-events.mjs';
import {createTeamSettlement} from './team-settlement.mjs';
import {createTeamRuntime} from './team-runtime.mjs';
import {openTeamDeliveryPipeline} from './team-delivery-pipeline.mjs';
import {createOwnerLeadProposal} from './team-owner-lead-proposal.mjs';
import {createOrdinaryOwnerProposalTransport} from './team-ordinary-owner-proposal.mjs';
import {assertRecruitableRole,isConsultationOnlyRole} from './team-product-talent.mjs';
import {inspectProductSkillDrafts,stageProductSkillDrafts,productSkillSource,approveGameProductSkills,gameProductRecruitmentReady,productSkillIds} from './team-product-skill-drafts.mjs';
import {createTeamDeliveryNativePhase,planNativeDeliveryAssignments} from './team-delivery-native-phase.mjs';
import {projectAutonomousDelivery} from './team-delivery-view.mjs';
// Internal composition root. HTTP/MCP authorization belongs at the boundary.
// Adapters must supply real lease, context, session and health verification.
export function openTeamService({dataRoot,workspaceRoot,adapters,providers,intervalMs=5000}={}){
 if(!isAbsolute(dataRoot??'')||!isAbsolute(workspaceRoot??'')||!adapters||['resolveSession','resolveRepository','resolveBase','acquireLeases','verifyLeases','buildContext','health','policy','verifyTaskEvidence','withSettlementLock','verifyAcceptance','revokeTaskAccess'].some(k=>typeof adapters[k]!=='function'))throw new Error('team_service_dependencies_required');
 mkdirSync(dataRoot,{recursive:true,mode:0o700});
 const opened=[];
 const open=(factory,name,options)=>{const s=factory(join(dataRoot,name+'.sqlite'),options);opened.push(s);return s;};
 try{
  const projectTypes=open(openTeamProjectTypes,'project-types');
  const workState=open(openProjectWorkState,'project-work-state');
  const members=open(openTeamMembers,'members',{hasRole:projectTypes.hasRole}),tasks=open(openTeamTaskPlan,'tasks',{hasRole:projectTypes.hasRole}),dispatches=open(openTeamDispatchStore,'dispatches',{allowNew:workState.allowsNew}),events=open(openTeamEvents,'events'),workspaces=open(openTeamWorkspaces,'workspaces',{workspaceRoot}),reviews=open(openTeamReview,'reviews');
  const roleProfiles=open(openTeamRoleProfiles,'role-profiles',{hasRole:projectTypes.hasRole});
  const skills=open(openTeamSkillRegistry,'skills');
  const logical=open(openTeamLogicalEnvironment,'logical-environments');
  const grants=open(openTeamCapabilityGrants,'capability-grants');
  const authorizeCapability=createTeamCapabilityPolicy({members,profiles:roleProfiles,resolveGrants:(_principal,lease)=>grants.resolve(lease)});
  const organization=open(openTeamOrganizationGraph,'organization',{members});
  const secretaryRoot=join(dataRoot,'secretary');
  const secretaryProjects=adapters.secretaryProjects??[];
  if(!Array.isArray(secretaryProjects))throw Error('secretary_pilot_invalid');
  // Default production is unchanged; explicit operator-selected project
  // scope only. Revoking the pilot replaces the local grant with no projects.
  const secretary=secretaryProjects.length?openTeamSecretaryIngress({root:secretaryRoot,projects:secretaryProjects,policy:adapters.policy,members,tasks,verifyEvidence:adapters.verifySecretaryEvidence,requireBoundText:adapters.secretaryRequireBoundText===true,allowNew:workState.allowsNew}):null;
  if(secretary)opened.push(secretary);
  else if(existsSync(join(secretaryRoot,'worker-grant.json')))writeSecretaryWorkerGrant(secretaryRoot,[]);
  const requireSecretary=p=>{ensure();if(!secretary?.isEnabled(p))throw Error('secretary_project_denied');return secretary;};

  const productReports=open(openProductReports,'product-reports');
  const productRequests=open(openTeamProductRequests,'product-requests');
  const planReview=open(openTeamPlanReview,'plan-review',{requests:productRequests,members});
  const mailbox=open(openTeamMailbox,'mailbox',{members});
  const activeDispatch=(p,id)=>dispatches.unsettled(p).find(d=>d.id===id);
  const allowWorkLane=({projectKey:p,memberId,generation,kind,workKey})=>{
   const state=workState.read(p).state;if(state==='open')return true;if(state==='stopped')return false;
   if(kind==='task'&&workKey.startsWith('task:')){const d=activeDispatch(p,workKey.slice(5));return !!d&&d.member_id===memberId&&d.generation===generation;}
   if(kind==='message'&&workKey.startsWith('msg:')||kind==='instruction'&&workKey.startsWith('lead-round:')){
    const parent=mailbox.continuationFor(p,workKey.slice(kind==='message'?4:11));
    const d=parent&&activeDispatch(p,parent.dispatch);
    return !!d&&d.state==='acknowledged'&&(kind==='message'?parent.member===memberId&&parent.generation===generation:parent.lead===memberId&&parent.lead_generation===generation);
   }
   // Existing enrollment can finish if the exact creation is already complete.
   if(kind==='instruction'&&workKey.startsWith('onboard:'))return chatCreations.list(p).some(r=>r.member_id===memberId&&r.generation===generation&&r.state==='complete')&&members.get(p,memberId)?.generation===generation;
   return false;
  };
  const execution=open(openEmployeeExecution,'employee-execution',{allowNew:allowWorkLane});
  const chatRegistry=open(openTeamChatRegistry,'chat-registry');
  const nodeDirectory=adapters.providerNodeDirectory;
  const nodeSelection=adapters.providerNodeSelectionEnabled===true&&typeof nodeDirectory?.verifyCandidate==='function'?
   open(openProviderNodeSelection,'provider-node-pilot-bindings',{directory:nodeDirectory,members,registry:chatRegistry,allowWorkChat:adapters.operatorNodeWorkChat===true,allowProject:p=>p==='ai-team-lab'||adapters.operatorNodeWorkChat===true&&!!chatRegistry.userProject(p),
    active:(p,id)=>execution.active(p,id)||dispatches.unsettled(p).some(d=>d.member_id===id)}):null;
  const canUseNodeSelection=async p=>{
   if(!nodeSelection)return false;
   const policy=await adapters.policy(p);
   return policy?.authorized===true&&policy.paused===true&&(p==='ai-team-lab'||adapters.operatorNodeWorkChat===true&&policy.allowManagedProjectStaffing===true&&!!chatRegistry.userProject(p));
  };
  const registerManagedProject=r=>{
   const result=projectTypes.registerProject(r.projectKey,'development');
   adapters.projectSetup.register(r);
   return {...result,...r,leadBound:false,automaticDispatchEnabled:false};
  };
  if(adapters.projectSetup)for(const p of chatRegistry.userProjects())registerManagedProject(p);
  const localProjectSetupPending=new Set();
  const chatProjectProvisionPending=new Set();
  const runStandaloneChatProvision=async p=>{
   ensure();const provider=adapters.projectSetup?.alProjects;
   const item=chatRegistry.userProject(p);
   if(!provider||!item||(await adapters.policy(p))?.authorized!==true)throw Error('automatic_chat_project_unavailable');
   ensure();
   const current=chatRegistry.userProject(p);
   if(current.providerProjectId)return {state:'linked',providerProjectId:current.providerProjectId};
   const op=chatRegistry.reserveUserProvision(p,'AL '+current.label.normalize('NFC').trim().replace(/\s+/g,' '));
   if(chatProjectProvisionPending.has(p))return {state:'pending',name:op.name};
   chatProjectProvisionPending.add(p);
   try{
    const receipt=await provider.create({requestId:op.requestId,name:op.name});ensure();
    if(!receipt||receipt.requestId!==op.requestId||receipt.name!==op.name)throw Error('automatic_chat_project_receipt_unverified');
    if(receipt.state==='complete'&&/^g-p-[a-f0-9]{32}$/.test(receipt.projectId??'')){
     const live=await adapters.projectSetup.verifyChatProject(receipt.projectId);ensure();
     if(live.name!==op.name)throw Error('automatic_chat_project_receipt_unverified');
     const row=chatRegistry.linkUserProjectChat(p,live);registerManagedProject(row);
     chatRegistry.recordUserProvision(p,op.requestId,'linked');
     return {state:'linked',name:live.name,providerProjectId:row.providerProjectId};
    }
    const state=receipt.state==='uncertain'?'uncertain':'pending';
    chatRegistry.recordUserProvision(p,op.requestId,state);
    return {state,name:op.name};
   }catch(e){
    const message=String(e?.message??'');
    const blocked=['project_name_exists','project_creation_ui_unverified','team_chat_project_already_registered'].includes(message);
    const state=blocked?'blocked':'uncertain',code=blocked?message:'automatic_chat_project_unverified';
    chatRegistry.recordUserProvision(p,op.requestId,state,code);
    return {state,name:op.name,code};
   }finally{chatProjectProvisionPending.delete(p);}
  };

  const describeManagedGit=async p=>{
   const source=chatRegistry.userProject(p);
   if(!source)return null;
   const observed=source.checkoutId?await Promise.resolve().then(()=>adapters.projectSetup?.gitFor(source.checkoutId)).catch(()=>null):null;
   if(observed&&observed.workingDirectory===source.workingDirectory)return {...observed,available:true};
   return {workingDirectory:source.workingDirectory,repository:source.repository,available:false,
    checkoutId:source.checkoutId,hasRemote:!!source.repository,branch:null,commit:null,detached:false};
  };
  const projectDocuments=createTeamProjectDocuments({
   authorize:async p=>!closed&&(await adapters.policy(p))?.authorized===true,
   resolve:async p=>{
    const record=chatRegistry.userProject(p);
    if(record){
     if(!record.checkoutId||!record.workingDirectory)return {state:'no_checkout'};
     const git=await describeManagedGit(p);
     if(!git?.available)return {state:'checkout_unavailable'};
     if(!git.commit)return {state:'no_commit'};
     return {state:'ready',projectKey:p,path:git.workingDirectory,commit:git.commit};
    }
    const approved=await adapters.inspectProjectDocumentsTarget?.(p);
    if(!approved)return {state:'no_checkout'};
    if(approved.verified!==true||approved.projectKey!==p)return {state:'checkout_unavailable'};
    return {state:'ready',projectKey:p,path:approved.path,commit:approved.baseCommit};
   }
  });
  const chatCreations=open(openTeamCreationStore,'chat-creations',{allowNew:workState.allowsNew});
  const chatEnrollment=createTeamChatEnrollment({registry:chatRegistry,members,execution,authorizeProject:async p=>(await adapters.policy(p))?.authorized===true});
  const waits=open(openTeamMessageWaits,'message-waits',{members,mailbox});
  const waitEscalation=createTeamWaitEscalation({waits,members,organization,mailbox,events});
  const staffing=open(openTeamWorkforceRequests,'staffing');
  const staffingProvision=createTeamStaffingProvision({staffing,members,organization,canProvision:role=>!isConsultationOnlyRole(role)});
  const behavior=open(openTeamBehaviorLog,'behavior');
  const recordBehavior=(projectKey,event)=>{try{behavior.record(projectKey,event);}catch(e){try{adapters.onBehaviorLogError?.(e);}catch{}}};
  const enrollmentIncidents=open(openTeamEnrollmentIncidents,'enrollment-incidents');
  const onboardingReceipts=open(openTeamOnboardingStore,'onboarding-receipts');
  const stores={chatCreations,onboardingReceipts,staffing,waits,execution,organization,mailbox,grants,logical,skills,roleProfiles,projectTypes,members,tasks,dispatches,events,workspaces,reviews,chatRegistry};
  const deliveryAdapter=adapters.deliveryPipeline;
  const deliveryAuthorized=async r=>{
   if(closed)return false;
   const policy=await adapters.policy(r.projectKey), scope=policy?.deliveryScope;
   if(closed||policy?.authorized!==true||policy.deliveryPaused===true||!scope||
      !['id','requestRevision','version','phaseId','targetId','baseCommit'].every(k=>scope[k]===r[k]))return false;
   try{return planReview.finalized(r.projectKey,r).nodes.some(n=>n.id===r.phaseId&&n.kind==='phase');}
   catch{return false;}
  };
  const nativePhaseAllowed=async r=>{
   if(await deliveryAuthorized(r)!==true)return false;
   const policy=await adapters.policy(r.projectKey),s=policy?.hierarchicalPhaseScope;
   return !closed&&policy?.authorized===true&&policy.paused!==true&&policy.allowHierarchicalPlanExecution===true&&
    s?.requestId===r.id&&s.requestRevision===r.requestRevision&&s.version===r.version&&
    Array.isArray(s.phaseIds)&&s.phaseIds.includes(r.phaseId);
  };
  const nativeImplementation=deliveryAdapter?.nativeImplementation===true?createTeamDeliveryNativePhase({
   authorize:nativePhaseAllowed,reviews,readTasks:p=>tasks.list(p),
   readPhaseNodes:r=>{
    const nodes=planReview.finalized(r.projectKey,r).nodes;
    const byId=new Map(nodes.map(n=>[n.id,n]));
    return nodes.filter(n=>{
     if(n.kind!=='task')return false;
     let phase=n;while(phase.parentId!==null)phase=byId.get(phase.parentId);
     return phase.id===r.phaseId;
    }).map(n=>n.id);
   },
   open:async r=>{
    if(await nativePhaseAllowed(r)!==true)throw Error('native_delivery_disabled');
    const p=r.projectKey,exact=planReview.finalized(p,r);
    tasks.hierarchical.stage(p,exact,n=>validPlanAssignee(p,n));
    tasks.hierarchical.release(p,exact,n=>validPlanAssignee(p,n)&&
     onboardingReceipts.ready(p,n.memberId,n.generation,roleProfiles.get(p,n.requiredRole)?.revision??0),{phaseId:r.phaseId});
   },
   progress:async r=>{
    const p=r.projectKey;
    if(await nativePhaseAllowed(r)!==true)return;
    const policy=await adapters.policy(p);
    if(policy.requireV1Readiness===true&&!inspectTeamReadiness({adapters,providers,policy,responseEnabled,messageEnabled}).configurationReady)return;
    if(pollInitialTasks)await pollInitialTasks(p,policy);
    const drained=await consumer.drain(p);
    if(drained.blocked!==null||drained.hasMore===true||dispatches.unsettled(p).some(d=>['reserved','sending','uncertain'].includes(d.state)))return;
    const membersReady=members.list(p).filter(m=>onboardingReceipts.ready(p,m.id,m.generation,roleProfiles.get(p,m.role)?.revision??0)&&
     !execution.active(p,m.id)&&!waits.list(p).some(w=>w.waiter===m.id&&w.generation===m.generation&&w.state==='waiting'));
    const assignments=planNativeDeliveryAssignments(r,{tasks:tasks.list(p),members:membersReady,health:await adapters.health(p,stores),
     maxParallel:policy.maxParallel??4});
    const assignment=assignments[0];
    if(!assignment||await nativePhaseAllowed(r)!==true||(await bridge.availability(assignment)).mode!=='automatic'||
       await nativePhaseAllowed(r)!==true)return;
    const sent=await dispatcher.dispatch(assignment);
    const d=sent.dispatch;
    events.publish({projectKey:p,eventKey:'dispatch:'+d.id+':'+d.state,type:'dispatch.'+d.state,
     payload:{dispatchId:d.id,taskId:d.task_id,memberId:d.member_id,generation:d.generation}});
   },
   inspectCandidate:typeof deliveryAdapter.inspectImplementation==='function'?(r,proof)=>deliveryAdapter.inspectImplementation(r,proof,stores):null
  }):null;
  const delivery=deliveryAdapter?open(openTeamDeliveryPipeline,'delivery-pipeline',{
   authorize:r=>(r.step===undefined||r.step==='implement')&&nativeImplementation?nativePhaseAllowed(r):deliveryAuthorized(r),
   start:r=>r.step==='implement'&&nativeImplementation?nativeImplementation.start(r):deliveryAdapter.start(r,stores),
   inspect:r=>r.step==='implement'&&nativeImplementation?nativeImplementation.inspect(r):deliveryAdapter.inspect(r,stores)
  }):null;
  const pilotChat=adapters.nodeChatPilot;
  const enrollmentPin=s=>members.enrollmentNode(s.projectKey,s.memberId,s.generation);
  const routeSelection={pin(p,id,g){
   const manual=nodeSelection?.pin(p,id,g),enrollment=members.enrollmentNode(p,id,g),m=members.get(p,id);
   if(!enrollment||manual&&nodeSelection.workChatEnabled({projectKey:p,memberId:id,generation:g,projectId:enrollment.projectId,conversationId:m.session_key}))return manual;
   return m.generation===g&&m.session_key?{nodeId:enrollment.nodeId,revision:0,projectId:enrollment.projectId,conversationId:m.session_key}:null;
  }};
  const explicitlySelected=s=>!!enrollmentPin(s)||adapters.operatorNodeWorkChat===true&&nodeSelection?.workChatEnabled(s)===true;
  const fixtureSelected=s=>s.projectKey==='ai-team-lab'&&s.projectId===pilotChat?.projectId&&s.accountId===pilotChat?.registryAccountId&&pilotChat.conversationIds.includes(s.conversationId);
  const ordinaryConfig=adapters.ordinaryChromeConfig;
  // Derive created routes only from BR's durable creation reservation and
  // exact registered identity. The caller cannot supply a linked request ID.
  const ordinaryCreationRow=s=>typeof s?.projectKey!=='string'?null:chatCreations.list(s.projectKey).find(r=>r.member_id===s.memberId&&r.generation===s.generation&&r.creationTransport?.kind==='ordinary_chrome')??null;
  const ordinaryAssigned=s=>!!ordinaryCreationRow(s)||ordinaryConfig?.select(s)===true;
  function createdPin(s){const row=ordinaryCreationRow(s);if(!ordinaryConfig?.linkedCreationEnabled||!row||row.state!=='complete'||row.verifiedInstant!==true||row.account_id!==s.accountId||row.project_id!==s.projectId||row.conversation_id!==s.conversationId)return null;
   const reg=chatRegistry.get(s.projectKey,s.conversationId),current=members.get(s.projectKey,s.memberId),target=ordinaryConfig.creationTarget({projectKey:s.projectKey,projectId:s.projectId,accountId:s.accountId});
   if(reg?.member_id!==s.memberId||reg.generation!==s.generation||!current||current.state==='retired'||!(current.generation===s.generation&&current.session_key===s.conversationId||current.generation+1===s.generation&&current.session_key===null&&['unbound','replacement_pending'].includes(current.state))||target?.nodeId!==row.creationTransport.nodeId||target.profileId!==row.account_id)return null;
   return {nodeId:target.nodeId,projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,accountId:s.accountId,profileId:s.accountId,providerProjectId:s.projectId,conversationId:s.conversationId,creationRequestId:row.request_id,creationPayloadHash:row.creationTransport.payloadHash};
  }

  const nodeLeases=ordinaryConfig||((pilotChat||adapters.operatorNodeWorkChat===true)&&nodeSelection&&typeof nodeDirectory?.workChatTransport==='function')?open(openProviderNodeLeases,'provider-node-pilot-chat-leases'):null;
  const ordinarySelection=ordinaryConfig?open(openOrdinaryChromeSelection,'ordinary-chrome-selection',{config:ordinaryConfig,resolveScope:chatRegistryScope,canSelect:async(p,write)=>{const policy=await adapters.policy(p);return !closed&&policy?.authorized===true&&policy.allowOwnerWorkChat===true&&(!write||policy.paused===true);},isIdle:s=>{const m=members.get(s.projectKey,s.memberId);return m?.generation===s.generation&&m.session_key===s.conversationId&&m.state==='idle'&&!m.task_id&&!m.dispatch_id&&!execution.active(s.projectKey,s.memberId)&&!dispatches.unsettled(s.projectKey).some(d=>d.member_id===s.memberId)&&!nodeLeases.activeForConversation(s.conversationId);}}):null;
  const ordinaryRoute=ordinaryConfig?createOrdinaryChromeEmployeeRoute({...ordinaryConfig,resolvePin:s=>ordinaryCreationRow(s)?createdPin(s):ordinarySelection?.enabled(s)?ordinaryConfig.resolvePin(s):null,leases:nodeLeases}):null;
  const pilotRoute=(pilotChat||adapters.operatorNodeWorkChat===true)&&nodeSelection&&typeof nodeDirectory?.workChatTransport==='function'?
   createLabProviderWorkChatRoute({selection:routeSelection,directory:nodeDirectory,leases:nodeLeases,operator:adapters.operatorNodeWorkChat===true,allowScope:s=>fixtureSelected(s)||explicitlySelected(s)}):null;
  const ownerWorkChat=pilotRoute&&!adapters.ownerWorkChat?createOwnerWorkChat({selectedNodeRoute:pilotRoute,
    scopes:[{projectKey:'ai-team-lab',accountId:pilotChat.registryAccountId,projectId:pilotChat.projectId}],
    store:open(openOwnerWorkChat,'owner-work-chat-node-pilot'),members,chatRegistry,execution,
    allowBoundChat:(p,m)=>p==='ai-team-lab'&&pilotChat.conversationIds.includes(m.session_key),
    allowed:async p=>!closed&&await canUseNodeSelection(p)
   }):adapters.ownerWorkChat?createOwnerWorkChat({...adapters.ownerWorkChat,
   store:open(openOwnerWorkChat,'owner-work-chat'),members,chatRegistry,execution,
   ordinaryNodeRoute:ordinaryRoute,selectOrdinaryForScope:ordinaryAssigned,selectedNodeRoute:pilotRoute,selectNodeForScope:s=>fixtureSelected(s)||explicitlySelected(s),registryAccountFor:(p,m,g)=>{
    // A linked ordinary creation has its own independently verified Profile,
    // which need not be the legacy managed-project default account.
    const row=ordinaryCreationRow({projectKey:p,memberId:m,generation:g});
    if(row){const scope=chatRegistryScope(p,m,g);return scope&&createdPin(scope)?scope.accountId:null;}
    return members.enrollmentNode(p,m,g)?.accountId??null;
   },
   allowAttachments:adapters.ownerWorkChat.allowAttachments,
   allowBoundChat:(p,m)=>!ordinaryCreationRow({projectKey:p,memberId:m.id,generation:m.generation})&&!members.signedStage(p,m.id,m.generation-2)||
    onboardingReceipts.ready(p,m.id,m.generation,roleProfiles.get(p,m.role)?.revision??0),
   allowed:async p=>{const policy=await adapters.policy(p);return !closed&&policy?.authorized===true&&policy.allowOwnerWorkChat===true;}
  }):null;
  const chatRecoveryReviews=open(openChatRecoveryReviews,'chat-recovery-reviews');
  const makeChatRecovery=(projectKey,m,{excludedHandoffLaneId=null}={})=>{
   const health=ownerWorkChat?.health(projectKey,m.id,m.generation);
   const lane=execution.active(projectKey,m.id);
   const task=m.task_id?visibleTasks(projectKey).find(t=>t.id===m.task_id):null;
   const visibleIds=new Set(visibleTasks(projectKey).map(t=>t.id));
   if(m.task_id&&!task&&tasks.list(projectKey).some(t=>t.id===m.task_id))return null;
   const card=buildChatRecovery({projectKey,member:m,task,lanes:lane&&!(lane.kind==='handoff'&&lane.id===excludedHandoffLaneId)?[lane]:[],
    dispatches:dispatches.unsettled(projectKey).filter(d=>visibleIds.has(d.task_id)),ownerChat:health?.latest,lastConfirmedAt:health?.lastConfirmedAt});
   return card?{...card,reviewedAt:chatRecoveryReviews.find(card)}:null;
  };
  const chatBindingDigest=s=>createHash('sha256').update(JSON.stringify([s.projectKey,s.memberId,s.generation,s.conversationId,s.projectId,s.accountId,s.writerNodeId,s.route])).digest('hex');
  const readOrdinaryHealth=createOrdinaryProviderHealth({config:ordinaryConfig});
  const secretaryIncidents=secretary?open(openSecretaryIncidents,'secretary-incidents'):null;
  const incidentEnabled=async p=>!closed&&secretary?.isEnabled(p)===true&&
   (await adapters.policy(p))?.authorized===true&&(await secretary.ownerSettings(p)).teamEnabled===true;
  const secretaryIncidentWatch=secretaryIncidents?createSecretaryIncidentWatch({
   projects:secretaryProjects,enabled:incidentEnabled,members:p=>members.list(p),
   recovery:makeChatRecovery,incidents:secretaryIncidents,
   readLocalReceipt:(p,row)=>createIncidentLocalReceiptReader({dispatches,execution,ownerWorkChat,screenshotTransfers})(p,row),
   observeNodes:createIncidentNodeObserver({members:p=>members.list(p),scopeFor:chatRegistryScope,nodeDirectory,
    ordinaryHealth:readOrdinaryHealth,enabled:incidentEnabled,onError:adapters.onError}),
   conversationCandidates:p=>members.list(p).filter(m=>m.session_key&&['idle','working','waiting'].includes(m.state)).flatMap(m=>{
    try{
     const s=chatRegistryScope(p,m.id,m.generation);
     if(!s?.writerNodeId||s.route==='ordinary_chrome'||s.route==='ordinary_selection_required'||!nodeDirectory?.accountMatches(s.writerNodeId,s.accountId))return [];
     return [{memberId:m.id,generation:m.generation,nodeId:s.writerNodeId,binding:chatBindingDigest(s)}];
    }catch{return [];}
   }),
   checkConversation:async(p,x)=>{
    if(!await incidentEnabled(p))return null;
    const s=chatRegistryScope(p,x.memberId,x.generation);
    if(!s||s.route==='ordinary_chrome'||s.route==='ordinary_selection_required'||chatBindingDigest(s)!==x.binding)return null;
    const proof=await nodeDirectory.enrollmentBindingHealth({nodeId:s.writerNodeId,accountId:s.accountId,profileId:s.accountId,projectId:s.projectId},s.conversationId);
    if(!await incidentEnabled(p))return null;
    const fresh=chatRegistryScope(p,x.memberId,x.generation);
    if(!fresh||chatBindingDigest(fresh)!==x.binding)return null;
    let handoff='not_applicable';
    if(proof?.state==='missing'){
     const m=members.get(p,x.memberId),lead=members.list(p).find(v=>v.role==='lead'&&v.id!==m.id&&v.state==='idle'&&!!v.session_key);
     const policy=await adapters.policy(p);
     if(m.task_id||m.dispatch_id||execution.active(p,m.id)||dispatches.unsettled(p).some(d=>d.member_id===m.id))handoff='old_work_unsettled';
     else if(!lead||!chatRegistryScope(p,lead.id,lead.generation)||!onboardingReceipts.ready(p,lead.id,lead.generation,roleProfiles.get(p,'lead')?.revision??0)||!successionEnabled(policy))handoff='lead_unavailable';
     else handoff='review_handoff';
    }
    return {...x,state:['missing','verified'].includes(proof?.state)?proof.state:'unverified',handoff};
   },
   attachmentCandidates:async p=>await screenshotAuthorized(p)?screenshotTransfers?.recoveryCandidates(p)??[]:[],
   reconcileAttachment:async(p,memberId,generation,messageId)=>{
    if(!screenshotTransfers||!await incidentEnabled(p))return null;
    return screenshotTransfers.reconcileIncident(p,{memberId,generation,messageId});
   },
   canCheckEmployee:(p,memberId,generation,id)=>{
    const lane=execution.get(p,id),m=members.get(p,memberId);
    return !!messageDelivery&&m.generation===generation&&lane?.member===memberId&&lane.generation===generation&&
     lane.kind==='message'&&['running','uncertain'].includes(lane.state)&&adapters.shouldPollMessage?.(lane)===true;
   },
   reconcileEmployee:async(p,memberId,generation,id)=>{
    if(!messageDelivery||!await incidentEnabled(p))return null;
    const lane=execution.get(p,id),member=members.get(p,memberId);
    if(!lane||lane.member!==memberId||member.generation!==generation||lane.generation!==generation||
       lane.kind!=='message'||!['running','uncertain'].includes(lane.state)||
       adapters.shouldPollMessage?.(lane)!==true)return null;
    try{
     const result=await messageDelivery.reconcile(p,id,{});
     if(result?.id===id&&result.member===memberId&&result.generation===generation&&result.state==='settled')
      return {id,memberId,generation,state:'complete'};
    }catch(e){if(e?.message!=='message_completion_unverified')throw e;}
    return null;
   },
   reconcileOriginal:async(p,memberId,expectedGeneration,messageId)=>{
    if(!ownerWorkChat||!await incidentEnabled(p))return null;
    return ownerWorkChat.reconcileOriginal(p,{memberId,expectedGeneration,messageId});
   },onError:adapters.onError
  }):null;
  const chatHandoffAcks=open(openChatHandoffAcks,'chat-handoff-acks');
  const makeHandoffSignoff=readPackage=>createChatHandoffSignoff({store:chatHandoffAcks,async readScope(args){
   ensure();const policy=await adapters.policy(args.projectKey);ensure();
   if(policy?.authorized!==true||policy.allowOwnerWorkChat!==true)throw Error('chat_handoff_signoff_scope_denied');
   const expected=adapters.ownerWorkChat?.scopes?.find(s=>s.projectKey===args.projectKey);
   const client=adapters.ownerWorkChat?.client;
   if(!expected||typeof client?.conversation!=='function')throw Error('chat_handoff_signoff_unavailable');
   const destination=parseChatGPTSessionUrl(args.targetUrl);
   if(destination.projectId!==expected.projectId)throw Error('chat_handoff_signoff_scope_denied');
   const exact=()=>{
    const m=members.get(args.projectKey,args.memberId);
    const source=chatRegistry.get(args.projectKey,m?.session_key??'');
    const proof=source&&chatRegistry.verification(args.projectKey,source.chat_id);
    const mapped=chatRegistry.listProjects().find(s=>s.project_key===args.projectKey);
    const target=chatRegistry.get(args.projectKey,destination.chatId);
    const activeTarget=members.list(args.projectKey).some(m=>m.session_key===destination.chatId);
    if(m?.generation!==args.expectedGeneration||m.state!=='idle'||m.task_id||m.dispatch_id||
      m.session_key===destination.chatId||!m.session_key||execution.active(args.projectKey,m.id)||
      dispatches.unsettled(args.projectKey).some(d=>d.member_id===m.id)||
      source?.member_id!==m.id||source.generation!==m.generation||proof?.account_id!==expected.accountId||
      proof.generation!==m.generation||mapped?.provider_project_id!==expected.projectId||activeTarget||
      target&&(target.member_id!==m.id||target.generation!==replacementTargetGeneration(m.generation)))throw Error('chat_handoff_signoff_scope_denied');
    return m.session_key;
   };
   const sourceChatId=exact();
   const live=await verifyChatDockMembership(client,{accountId:expected.accountId,projectId:expected.projectId,conversationId:destination.chatId});
   if(!live.verified)throw Error('chat_handoff_signoff_chat_unverified');
   const packet=await readPackage(args.projectKey,args);
   ensure();if(exact()!==sourceChatId)throw Error('chat_handoff_signoff_scope_denied');
   return {scope:{projectKey:args.projectKey,memberId:args.memberId,generation:args.expectedGeneration,
    accountId:expected.accountId,providerProjectId:expected.projectId,sourceChatId,targetChatId:destination.chatId},packet};
  },async readConversation({accountId,targetChatId}){
   const result=await adapters.ownerWorkChat.client.conversation(accountId,targetChatId);return result?.conversation;
  }});
  const makeSignedChatSwitch=service=>createSignedChatSwitch({members,execution,
   verifyReady:args=>service.inspectChatHandoffSwitch(args.projectKey,args),
   validateCurrent(args,lane){
    ensure();
    const p=args.projectKey,m=members.get(p,args.memberId),a=chatHandoffAcks.read(p,m.id,args.expectedGeneration);
    const snapshot=makeChatRecovery(p,m,{excludedHandoffLaneId:lane.id});
    const target=parseChatGPTSessionUrl(args.targetUrl),active=execution.active(p,m.id);
    const parked=waits.list(p).some(w=>w.waiter===m.id&&w.generation===m.generation&&w.state==='waiting');
    if(m.generation!==args.expectedGeneration||m.state!=='idle'||m.task_id||m.dispatch_id||parked||
     active?.id!==lane.id||active.state!=='reserved'||active.kind!=='handoff'||
     snapshot?.digest!==args.expectedDigest||!snapshot.reviewedAt||!a?.receipt||
     a.id!==args.signoffId||a.packageDigest!==args.packageDigest||
     a.targetChatId!==target.chatId||a.providerProjectId!==target.projectId||a.sourceChatId!==m.session_key||
     dispatches.unsettled(p).some(d=>d.member_id===m.id)||
     workspaces.list(p).some(w=>w.member_id===m.id&&w.generation===m.generation&&!['released','cancelled'].includes(w.state)))
     throw Error('signed_chat_stage_stale');
    return {oldChat:m.session_key,accountId:a.accountId,memberLabel:m.role};
   },
   registerCandidate(args,current){
    const p=args.projectKey,old=chatRegistry.get(p,args.targetChatId);
    const cached=old?chatRegistry.verification(p,args.targetChatId):null;
    if(old&&(old.member_id!==args.memberId||old.generation!==current.targetGeneration)||
     cached&&cached.account_id!==current.accountId)throw Error('signed_chat_candidate_conflict');
    const reg=chatRegistry.registerChat({projectKey:p,memberId:args.memberId,memberLabel:current.memberLabel,
     generation:current.targetGeneration,url:args.targetUrl,createdAt:Date.now()});
    if(reg.chat_id!==args.targetChatId||reg.generation!==current.targetGeneration)throw Error('signed_chat_candidate_unverified');
    const confirmed=chatRegistry.recordVerification(p,reg.chat_id,{accountId:current.accountId,generation:reg.generation,verifiedAt:Date.now()});
    return {chatId:reg.chat_id,generation:reg.generation,verified:confirmed.generation===reg.generation};
   }
  });
  const requireOwnerWorkChat=()=>{ensure();if(!ownerWorkChat)throw Error('owner_chat_unavailable');return ownerWorkChat;};
  const validationArchive=adapters.validationArchive??createValidationArchive();
  const visibleRequests=p=>validationArchive.requests(p,productRequests.list(p));
  const visibleTasks=p=>validationArchive.tasks(p,tasks.list(p));
  const visibleReports=p=>validationArchive.reports(p,productReports.list(p));
  const visibleLeaderRequests={...productRequests,pendingLeader:(p,opts)=>validationArchive.requests(p,productRequests.pendingLeader(p,opts))};
  const isOrdinaryLead=p=>members.list(p).some(m=>m.role==='lead'&&!['retired','removed'].includes(m.state)&&ordinaryAssigned({projectKey:p,memberId:m.id,generation:m.generation}));
  const ordinaryProposalAllowed=async p=>{const v=await adapters.policy(p);return v?.authorized===true&&v.allowOwnerWorkChat===true&&v.allowOrdinaryOwnerLeadProposal===true;};
  const ownerLeadAllowed=async p=>{const v=await adapters.policy(p);return v?.authorized===true&&(isOrdinaryLead(p)?!!ordinaryRoute&&v.allowOwnerWorkChat===true&&v.allowOrdinaryOwnerLeadProposal===true:v.allowOwnerLeadProposal===true);};
  const ordinaryProposalTransport=ordinaryRoute?createOrdinaryOwnerProposalTransport({route:ordinaryRoute,execution,allowed:ordinaryProposalAllowed,
   resolveScope:s=>chatRegistryScope(s.projectKey,s.memberId,s.generation),observeCreated:async s=>{const pin=createdPin(s);return !!pin&&await ordinaryConfig.observeCreated(pin);}}):null;
  const proposalTransportFor=s=>ordinaryAssigned(s)?ordinaryProposalTransport:adapters.planReviewTransport;
  const ownerLeadProposal=adapters.planReviewTransport||ordinaryProposalTransport?createOwnerLeadProposal({
   requests:productRequests,members,execution,transport:{ready:(s,st)=>proposalTransportFor(s)?.ready(s,st)??false,send:(s,st)=>{const tr=proposalTransportFor(s);if(!tr)throw Error('lead_provider_not_configured');return tr.send(s,st);},inspect:(s,st)=>proposalTransportFor(s)?.inspect(s,st)??null,reviewObserved:(s,st)=>proposalTransportFor(s)?.reviewObserved?.(s,st)??null},stores,allowed:ownerLeadAllowed,readObservedDocument:(p,args)=>projectDocuments.read(p,args),
   isReady:(p,m)=>(ordinaryAssigned({projectKey:p,memberId:m.id,generation:m.generation})?!!ordinaryProposalTransport:!!adapters.planReviewTransport)&&onboardingReceipts.ready(p,m.id,m.generation,roleProfiles.get(p,m.role)?.revision??0)
  }):null;
  const ordinaryPlanAllowed=async p=>{const v=await adapters.policy(p);return v?.authorized===true&&v.allowOwnerWorkChat===true&&v.allowOrdinaryOwnerLeadProposal===true&&v.allowOrdinaryPlanInvitations===true&&adapters.ordinaryPlanReviewEnabled?.(p)===true;};
  const ordinaryPlanTransport=ordinaryRoute?createOrdinaryOwnerProposalTransport({route:ordinaryRoute,execution,allowed:ordinaryPlanAllowed,purpose:'plan-review',
   resolveScope:s=>chatRegistryScope(s.projectKey,s.memberId,s.generation),observeCreated:async s=>{const pin=createdPin(s);return !!pin&&await ordinaryConfig.observeCreated(pin);}}):null;
  const planTransportFor=s=>ordinaryAssigned(s)?ordinaryPlanTransport:adapters.planReviewTransport;
  const planTextTransport={ready:(s,st)=>planTransportFor(s)?.ready(s,st)??false,send:(s,st)=>{const tr=planTransportFor(s);if(!tr)throw Error('plan_review_provider_not_configured');return tr.send(s,st);},inspect:(s,st)=>planTransportFor(s)?.inspect(s,st)??null,reviewObserved:(s,st)=>planTransportFor(s)?.reviewObserved?.(s,st)??null,reviewObservedRevisionDraft:(s,st)=>planTransportFor(s)?.reviewObservedRevisionDraft?.(s,st)??null};
  const planMemberReady=(p,m)=>{const s={projectKey:p,memberId:m.id,generation:m.generation};if(!onboardingReceipts.ready(p,m.id,m.generation,roleProfiles.get(p,m.role)?.revision??0))return false;if(!ordinaryAssigned(s))return !!adapters.planReviewTransport;const scope=chatRegistryScope(p,m.id,m.generation);return !!ordinaryPlanTransport&&adapters.ordinaryPlanReviewEnabled?.(p)===true&&!!scope&&!!createdPin(scope)&&ordinaryRoute.available(scope);};
  const draftOps=adapters.planReviewTransport||ordinaryPlanTransport?open(openPlanDraftOperations,'plan-draft-operations'):null;
  const leadDraft=draftOps?createLeadProviderDraft({requests:productRequests,plans:planReview,members,execution,
   operations:draftOps,transport:planTextTransport,stores,isReady:planMemberReady,finalizationRevision:(p,args)=>leadFinalization?.revisionRequest(p,args),
   record:(p,e)=>recordBehavior(p,{actorKind:'operator',actorId:'operator',source:'console',...e})}):null;
  const leadFinalization=draftOps?createLeadProviderFinalization({plans:planReview,members,execution,
   operations:draftOps,transport:planTextTransport,stores,isReady:planMemberReady,
   record:(p,e)=>recordBehavior(p,{actorKind:'operator',actorId:'operator',source:'console',...e})}):null;
  const planInvitations=draftOps?createPlanInvitationService({plans:planReview,members,execution,
   transport:planTextTransport,stores,isReady:planMemberReady,
   record:(p,e)=>recordBehavior(p,{actorKind:'operator',actorId:'operator',source:'console',...e})}):null;
  const planInvitationAllowed=async p=>{const policy=await adapters.policy(p);return !!planInvitations&&policy?.authorized===true&&(policy.allowPlanInvitations===true||await ordinaryPlanAllowed(p));};
  const enrollmentReadBudget=createEnrollmentReadBudget();
  function nodeEnrollment(p,pin){
   const t=nodeDirectory?.enrollmentTransport?.(pin.nodeId,pin.projectId,pin);
   if(!t)throw Error('pinned_enrollment_node_unavailable');
   const client=enrollmentReadBudget.client(p,pin,t.client);
   return {...t,...createChatDockEnrollmentTransport({client,scopes:[{projectKey:p,accountId:pin.accountId,projectId:pin.projectId}]})};
  }
  function ordinaryEnrollmentScope(s){
   const row=chatRegistry.get(s.projectKey,s.sessionKey),v=chatRegistry.verification(s.projectKey,s.sessionKey),projectId=chatRegistry.listProjects().find(p=>p.project_key===s.projectKey)?.provider_project_id;
   if(!row||row.member_id!==s.memberId||row.generation!==s.generation||v?.generation!==s.generation||!projectId)return null;
   return {projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,accountId:v.account_id,projectId,conversationId:s.sessionKey};
  }
  const ordinaryOnboarding=ordinaryRoute?createOrdinaryChromeOnboardingTransport({route:ordinaryRoute,resolveScope:ordinaryEnrollmentScope,personaEnabled:process.env.OPENCLAW_EMPLOYEE_PERSONA_V1==='1'}):null;
  async function resolveEnrollmentEvidence(s){
   if(ordinaryAssigned(s)){const b=ordinaryEnrollmentScope(s);if(!b||!ordinaryRoute?.available(b))return null;const linked=createdPin(b);if(!await (linked?ordinaryConfig.verifyCreated(linked):ordinaryConfig.verify(b,b.accountId)))return null;return {...s,authorized:true,verified:true,shared:false};}
   const pin=enrollmentPin(s);
   return pin?nodeEnrollment(s.projectKey,pin).resolveSessionEvidence(s,stores):adapters.resolveSessionEvidence?.(s,stores);
  }
  const sessionBindingVerifier=(ordinaryConfig||typeof adapters.resolveSessionEvidence==='function')?createTeamSessionBindingVerifier({members,resolveEvidence:resolveEnrollmentEvidence}):null;
  const observeEmployee=createEmployeeBehaviorObserver(recordBehavior);
  const onboardingTransport=adapters.employeeOnboardingTransport;
  const employeeInitialization=(onboardingTransport||ordinaryOnboarding)&&sessionBindingVerifier?createTeamEmployeeInitialization({
   members,execution,receipts:onboardingReceipts,verifyBinding:sessionBindingVerifier,transport:{
    send:s=>{if(ordinaryAssigned(s))return ordinaryOnboarding.send(s);const pin=enrollmentPin(s);return (pin?nodeEnrollment(s.projectKey,pin).employeeOnboardingTransport:onboardingTransport).send(s,stores);},
    inspectNotSubmitted:s=>ordinaryAssigned(s)?ordinaryOnboarding.inspectNotSubmitted(s):false,
    peekAcknowledgement:async s=>ordinaryAssigned(s)?!!(await ordinaryOnboarding.inspect(s)):null,
    inspect:s=>{if(ordinaryAssigned(s))return ordinaryOnboarding.inspect(s);const pin=enrollmentPin(s);return (pin?nodeEnrollment(s.projectKey,pin).employeeOnboardingTransport:onboardingTransport).inspect(s,stores);},
    ...(typeof onboardingTransport?.recoverUnsubmitted==='function'?{recoverUnsubmitted:s=>ordinaryAssigned(s)||enrollmentPin(s)?false:onboardingTransport.recoverUnsubmitted(s,stores)}:{})
   },
   createPacket:async scope=>{
    const principal=Object.freeze({});
    const whoami=createTeamSelfAwareness({members,profiles:roleProfiles,skills,grants,tasks,projectTypes,
     resolveIdentity:async v=>v===principal&&await sessionBindingVerifier(scope)===true?{...scope,verified:true}:null});
    return createTeamOnboarding({whoami,organization,resolveProjectBrief:adapters.resolveProjectBrief})(principal);
   }
  }):null;
  const initial=adapters.initialTaskDelivery;
  const ordinaryInitial=ordinaryRoute?createOrdinaryChromeInitialTask({route:ordinaryRoute,resolveScope:s=>chatRegistryScope(s.projectKey,s.memberId,s.generation),observe:s=>ordinaryConfig.observe(s),verifyCreated:async s=>{const pin=createdPin(s);return !!pin&&await ordinaryConfig.verifyCreated(pin);},stores,policy:p=>adapters.policy(p)}):null;
  const teamProviders=initial||ordinaryInitial?new Map(providers):providers;
  if(initial)teamProviders.set(initialTaskProviderKey,initial.provider(stores,p=>adapters.policy(p)));
  if(ordinaryInitial)teamProviders.set(ordinaryInitialTaskProviderKey,ordinaryInitial.provider);
  const initialRoute=s=>!!initial?.covered(s.projectKey)&&!!tasks.get(s.projectKey,s.taskId).hierarchicalPlan;
  const bridge=createTeamChatBridge({providers:teamProviders,
   resolveSession:s=>ordinaryAssigned(s)?ordinaryInitial?.resolve(s):initialRoute(s)?initial.resolve(s,stores):adapters.resolveSession(s,stores)});
  const responseEnabled=!!initial||!!ordinaryInitial||typeof adapters.verifyResponseCompletion==='function';
  const verifyTaskResponse=(lane,receipt)=>{
   if(ordinaryInitial&&ordinaryAssigned({projectKey:lane.project,memberId:lane.member,generation:lane.generation}))return ordinaryInitial.verifyResponse(lane,receipt);
   if(initial?.covered(lane.project)&&lane.kind==='task'&&lane.work_key?.startsWith('task:')){
    const d=dispatches.get(lane.project,lane.work_key.slice(5));
    if(initialRoute({projectKey:lane.project,taskId:d.task_id}))return initial.verifyResponse(lane,receipt,stores);
   }
   return typeof adapters.verifyResponseCompletion==='function'?adapters.verifyResponseCompletion(lane,receipt,stores):false;
  };
  const taskResponse=createTeamTaskResponse({execution,send:v=>bridge.send(v),verifyCompletion:verifyTaskResponse});
  const messageEnabled=typeof adapters.verifyResponseCompletion==='function'&&['resolveMessageRecipient','sendEmployeeMessage','verifyMessageDelivery'].every(k=>typeof adapters[k]==='function');
  const continuations=createTeamTaskContinuation({tasks,dispatches,members,mailbox,execution,getPolicy:p=>adapters.policy(p),
   available:messageEnabled});
  let leadRoundWake;
  const allowTeamMessage=async(p,row,generation)=>!ordinaryAssigned({projectKey:p,memberId:row.recipient,generation})&&await continuations.allowDelivery(p,row,generation)&&
   (leadRoundWake?await leadRoundWake.allowMessage(p,row):true);
  const messageDelivery=messageEnabled?createTeamMessageDelivery({execution,allowDelivery:allowTeamMessage,resolveRecipient:createTeamRecipientVerifier({members,resolveRecipient:(p,m)=>adapters.resolveMessageRecipient(p,m,stores)}),send:v=>adapters.sendEmployeeMessage(v,stores),verifyDelivery:(...args)=>adapters.verifyMessageDelivery(...args),verifyCompletion:(lane,receipt)=>adapters.verifyResponseCompletion(lane,receipt,stores)}):null;
  const pollEmployeeResponses=messageDelivery&&typeof adapters.shouldPollMessage==='function'?
   createMessageResponsePoller({members,execution,delivery:messageDelivery,shouldPoll:adapters.shouldPollMessage,onError:adapters.onError}):null;
  const messageScheduler=messageDelivery?createTeamMessageScheduler({members,mailbox,execution,delivery:messageDelivery,allowDelivery:async(p,m,g)=>allowWorkLane({projectKey:p,memberId:m.recipient,generation:g,kind:'message',workKey:'msg:'+m.id})&&await allowTeamMessage(p,m,g),onError:adapters.onError}):null;
  const memberLease=createTeamMemberLease({members,tasks,dispatches});
  mkdirSync(workspaceRoot,{recursive:true,mode:0o700});
  const git=createWorkspaceGit({workspaceRoot,resolveRepository:p=>adapters.resolveRepository(p,stores)});
  const inspectCheckpoint=createTeamTaskCheckpoint({tasks,dispatches,members,workspaces,git,reviews,execution});
  const screenshotAuthorized=async p=>{const flags=await adapters.policy(p);return flags?.authorized===true&&flags.allowEmployeeScreenshotTransfer===true;};
  const pilotRuntime=adapters.employeeScreenshotPilot;
  const qaScreenshotAllowed=async p=>{const flags=await adapters.policy(p);return flags?.authorized===true&&flags.allowEmployeeScreenshotTransfer===true&&flags.allowQaScreenshotWithoutIndividualReview===true;};
  const pilotEvidence=pilotRuntime?open(openPilotScreenshotEvidence,'employee-screenshot-evidence'):null;
  const reviewConfig=pilotRuntime?createProjectScreenshotPilot({...pilotRuntime,evidence:pilotEvidence,allowQaProject:qaScreenshotAllowed,workspaceRoot,stores,git,inspectCheckpoint}):adapters.employeeScreenshotReview;
  const screenshotReview=reviewConfig?open(openScreenshotApproval,'employee-screenshot-reviews',{authorizeOwner:reviewConfig.authorizeOwner,resolveCandidate:reviewConfig.resolveCandidate,allowProject:async p=>{const policy=await adapters.policy(p);return policy?.authorized===true&&policy.allowEmployeeScreenshotReview===true;}}):null;
  const ownerApprovedScreenshot=screenshotReview?createOwnerApprovedScreenshotResolver({...reviewConfig.git,reviews:screenshotReview}):null;
  const qaScreenshotTool={name:'openclaw_team_qa_screenshot',description:'Forward a committed QA screenshot to a same-project developer or lead under the project policy.',inputSchema:{type:'object',additionalProperties:false,required:['messageId','taskId','taskRevision','fileName'],properties:{messageId:{type:'string'},taskId:{type:'string'},taskRevision:{type:'integer',minimum:1},fileName:{type:'string'}}}};
  const screenshotTransfers=adapters.employeeScreenshotTransport?open(openTeamScreenshotTransfers,'employee-screenshot-transfers',{stores,authorize:screenshotAuthorized,...createEmployeeScreenshotTransport({...adapters.employeeScreenshotTransport,...(screenshotReview?{resolveArtifact:async x=>await reviewConfig.resolveQaAuthorized?.(x)??await ownerApprovedScreenshot(x)}:{}),stores})}):null;
  if(messageEnabled&&adapters.planReviewTransport&&draftOps)leadRoundWake=createLeadRoundWake({tasks,dispatches,members,mailbox,
   execution,operations:draftOps,continuations,transport:adapters.planReviewTransport,stores,
   getPolicy:p=>adapters.policy(p),isReady:(p,m)=>!ordinaryAssigned({projectKey:p,memberId:m.id,generation:m.generation})&&onboardingReceipts.ready(p,m.id,m.generation,roleProfiles.get(p,m.role)?.revision??0),
   inspectCheckpoint,record:(p,e)=>recordBehavior(p,{actorKind:'system',actorId:'openclaw',source:'system',...e})});
  const workspaceLease=createTeamWorkspaceLease({workspaces,git,resolveBase:s=>adapters.resolveBase(s,stores),verifyMember:s=>memberLease.verify(s)});
  const isLogical=s=>projectTypes.typeOf(s.projectKey)!=='development';
  const acquireEnvironment=async s=>{if(!isLogical(s))return workspaceLease.acquire(s);if(adapters.supportsLogicalEnvironment!==true)throw Error('logical_environment_disabled');return {...logical.acquire(s),kind:'logical'};};
  const verifyEnvironment=async(s,p)=>isLogical(s)?adapters.supportsLogicalEnvironment===true&&p?.kind==='logical'&&logical.verify(s,p):workspaceLease.verify(s,p);
  const hierarchicalDispatchAllowed=async s=>{
   const t=tasks.get(s.projectKey,s.taskId);
   if(validationArchive.hidden(s.projectKey,t.productRequestId))return false;
   if(!t.hierarchicalPlan)return true;
   const policy=await adapters.policy(s.projectKey);
   return t.executionHold===false&&policy?.authorized===true&&policy.paused!==true&&policy.allowHierarchicalPlanExecution===true;
  };
  const dispatcher=createTeamDispatcher({dispatches,acquireLeases:async s=>{
   if(!await hierarchicalDispatchAllowed(s))throw Error('hierarchical_execution_disabled');
   memberLease.acquire(s);const workspace=await acquireEnvironment(s);const grants=await adapters.acquireLeases(s,stores,workspace);return {workspace,grants};},verifyLeases:async(s,l)=>await hierarchicalDispatchAllowed(s)&&memberLease.verify(s)&&await verifyEnvironment(s,l.workspace)&&await adapters.verifyLeases(s,l.grants,stores,l.workspace)===true,buildContext:async(s,l)=>{const member=members.get(s.projectKey,s.memberId);const profile=roleProfiles.get(s.projectKey,member.role);const roleSkills=profile?await loadTeamRoleSkills({profile,projectKey:s.projectKey,role:member.role,resolveSkill:skills.resolve}):[];if(profile&&roleProfiles.get(s.projectKey,member.role)?.revision!==profile.revision)throw Error('stale_role_profile');return adapters.buildContext(s,l,stores,{projectType:projectTypes.typeOf(s.projectKey),roleProfile:profile,roleSkills});},send:async v=>{if(!await hierarchicalDispatchAllowed(v.scope))throw Error('hierarchical_execution_disabled');return responseEnabled?taskResponse.send(v):bridge.send(v);},verifyAck:(s,r)=>bridge.verifyAck(s,r)});
  const initialPollRoute=ordinaryInitial?{covered:p=>ordinaryConfig.coveredProject(p)||initial?.covered(p),inspectAcknowledgment:(p,d,st)=>ordinaryAssigned({projectKey:p,memberId:d.member_id,generation:d.generation})?ordinaryInitial.inspectAcknowledgment(p,d):initial?.inspectAcknowledgment(p,d,st)}:initial;
  const pollInitialTasks=initialPollRoute?createInitialTaskPoller({initial:initialPollRoute,stores,dispatcher,taskResponse,onError:adapters.onError,
   recordAck:(p,d)=>events.publish({projectKey:p,eventKey:'dispatch:'+d.id+':'+d.state,type:'dispatch.'+d.state,
    payload:{dispatchId:d.id,taskId:d.task_id,memberId:d.member_id,generation:d.generation}})}):null;
  const settlement=createTeamSettlement({dispatches,tasks,withSettlementLock:(p,id,fn)=>adapters.withSettlementLock(p,id,fn),verifyAcceptance:(s,t)=>adapters.verifyAcceptance(s,t,stores),freezeWorkspace:async s=>{
   if(isLogical(s))return logical.freeze(s);
   const w=workspaces.list(s.projectKey).find(r=>r.dispatch_id===s.dispatchId);
   if(!w||w.task_id!==s.taskId||w.member_id!==s.memberId||w.generation!==s.generation||!['active','frozen'].includes(w.state))return false;
   const proof=await git.inspect(w);
   if(proof.verified!==true||proof.id!==w.id||proof.dispatchId!==s.dispatchId)return false;
   if(w.state==='active')workspaces.transition(s.projectKey,w.id,{expectedState:'active',state:'frozen',generation:s.generation,verified:true});
   return workspaces.get(s.projectKey,w.id).state==='frozen';
  },revokeTaskAccess:s=>adapters.revokeTaskAccess(s,stores),releaseMember:s=>{
   if(members.released(s.projectKey,s.memberId,s))return true;
   const m=members.get(s.projectKey,s.memberId);
   members.releaseTask(s.projectKey,s.memberId,{...s,sessionKey:m.session_key,workReconciled:true});
   return members.released(s.projectKey,s.memberId,s);
  }});
  const handlers=createTeamTaskEventHandlers({tasks,verifyEvidence:e=>adapters.verifyTaskEvidence(e,stores)});
  const accepted=handlers.get('task.accepted');
  handlers.set('task.accepted',async event=>{
   const result=await accepted(event);
   if(result.verified!==true)return result;
   await settlement.settle({projectKey:event.projectKey,dispatchId:event.payload.dispatchId,evidenceId:event.payload.evidenceId});
   return {verified:true};
  });
  // Dispatch notifications are informational for this consumer only.
  for(const state of ['reserved','sending','acknowledged','uncertain','settled','cancelled','manual_required'])handlers.set('dispatch.'+state,async()=>({verified:true}));
  handlers.set('communication.wait_timeout',async()=>({verified:true}));
  const consumer=createTeamEventConsumer({events,handlers});
  const leaderEnabled=['resolveLeaderRecipient','sendLeaderInstruction','verifyLeaderDelivery','verifyLeaderCompletion'].every(k=>typeof adapters[k]==='function');
  const reportWork=p=>productAttention({requests:visibleRequests(p),reports:visibleReports(p),tasks:visibleTasks(p)}).reportWork;
  const leaderDelivery=leaderEnabled?createLeaderDelivery({requests:productRequests,execution,reportPending:(p,id,v,rv)=>reportWork(p).some(r=>r.id===id&&r.revision===v&&r.reportRevision===rv),resolveRecipient:(p,m)=>adapters.resolveLeaderRecipient(p,m,stores),send:v=>adapters.sendLeaderInstruction(v,stores),verifyDelivery:(lane,receipt)=>adapters.verifyLeaderDelivery(lane,receipt,stores),verifyCompletion:(lane,receipt)=>adapters.verifyLeaderCompletion(lane,receipt,stores)}):null;
  const leaderScheduler=leaderDelivery?createLeaderScheduler({requests:visibleLeaderRequests,members,execution,reportWork,delivery:leaderDelivery,isReady:async(p,m,g)=>onboardingReceipts.ready(p,m,g,roleProfiles.get(p,'lead')?.revision??0)}):null;
  async function syncEnrollmentIncidents(projectKey){
   const current=members.list(projectKey);
   const lead=current.find(m=>m.role==='lead'&&m.state!=='retired');
   const chats=await chatEnrollment.list(projectKey);
   const providerId=chatRegistry.listProjects().find(p=>p.project_key===projectKey)?.provider_project_id;
   const creations=chatCreations.list(projectKey).map(creationSummary);
   const onboarding=current.map(m=>({memberId:m.id,generation:m.generation,
    ready:onboardingReceipts.ready(projectKey,m.id,m.generation,roleProfiles.get(projectKey,m.role)?.revision??0)}));
   const lanes=current.map(m=>execution.active(projectKey,m.id)).filter(Boolean);
   let changed=0;
   for(const member of current){
    const view=projectMemberEnrollment({member,providerId,chats,creations,onboarding,lanes,leadOwnerId:lead?.id});
    const generation=member.session_key?member.generation:member.generation+1;
    if(generation<1)continue;
    const record=enrollmentIncidents.observe(projectKey,member.id,generation,view.enrollmentStatus);
    if(record.changed){
     changed++;
     recordBehavior(projectKey,{actorKind:'system',actorId:'system',action:'onboarding.incident',
      targetId:member.id,outcome:record.incident.open?'blocked':'completed',source:'system'});
    }
   }
   return {changed,leaderInbox:enrollmentIncidents.listOpen(projectKey)};
  }
  const snapshot=async projectKey=>{
   const policy=await adapters.policy(projectKey);
   if(workState.read(projectKey).state==='stopped')return {paused:true};
   if(policy?.authorized!==true||(projectTypes.typeOf(projectKey)!=='development'&&adapters.supportsLogicalEnvironment!==true))return {paused:true};
   if(policy.trackEnrollmentIncidents!==false){try{await syncEnrollmentIncidents(projectKey);}catch(e){adapters.onError?.(e);}}
   if(policy.requireV1Readiness===true&&!inspectTeamReadiness({adapters,providers,policy,responseEnabled,messageEnabled}).configurationReady)return {paused:true};
   const consumed=await consumer.drain(projectKey);
   if(consumed.blocked!==null||consumed.hasMore===true)return {paused:true};
   const accepting=workState.allowsNew(projectKey),draining=workState.read(projectKey).state==='draining';
   if(!accepting&&!draining)return {paused:true};
   if(accepting&&policy.paused!==true&&pollInitialTasks)await pollInitialTasks(projectKey,policy);
   if(draining&&pollEmployeeResponses&&policy.paused!==true)await pollEmployeeResponses(projectKey);
   // An interrupted send or partially acquired reservation needs explicit reconciliation.
   if(dispatches.unsettled(projectKey).some(d=>['reserved','sending','uncertain'].includes(d.state)))return {paused:true};
   if(accepting&&policy.paused!==true){staffingProvision.run(projectKey);for(const m of members.list(projectKey))ensureDefaultTeamRoleProfile({profiles:roleProfiles,projectTypes,projectKey,role:m.role});}
   waits.reconcile(projectKey);
   waits.expire(projectKey);
   if(accepting&&policy.paused!==true)waitEscalation.tick(projectKey);
   if(accepting&&policy.paused!==true&&policy.allowLeaderDelivery===true&&leaderScheduler)await leaderScheduler.tick(projectKey);
   if(accepting&&policy.paused!==true&&pollEmployeeResponses)await pollEmployeeResponses(projectKey);
   if(policy.paused!==true&&leadRoundWake){
    try{await leadRoundWake.tick(projectKey);}catch(e){adapters.onError?.(e);}
   }
   if(policy.paused!==true&&messageScheduler)await messageScheduler.tick(projectKey,{maxAttempts:4});
   const held=succession.blocked(projectKey);
   return {tasks:visibleTasks(projectKey),members:members.list(projectKey).filter(m=>!held.has(m.id+':'+m.generation)&&(policy.requireOnboarding!==true||onboardingReceipts.ready(projectKey,m.id,m.generation,roleProfiles.get(projectKey,m.role)?.revision??0))&&!execution.active(projectKey,m.id)&&!waits.list(projectKey).some(w=>w.waiter===m.id&&w.generation===m.generation&&w.state==='waiting')),health:await adapters.health(projectKey,stores),paused:!workState.allowsNew(projectKey)||policy.paused===true,allowHierarchicalExecution:policy.allowHierarchicalPlanExecution===true,maxParallel:policy.maxParallel??4};
  };
  const runtime=createTeamRuntime({snapshot,bridge,dispatcher,events,intervalMs,onError:adapters.onError});
  const validPlanAssignee=(p,n)=>{
   try{const m=members.get(p,n.memberId);return !!m.session_key&&m.generation===n.generation&&
    m.role===n.requiredRole&&['idle','working','waiting'].includes(m.state);}
   catch(e){if(e.message==='member_not_found')return false;throw e;}
  };
  const active=new Set();let closed=false;
  const sweepDelivery=async()=>{
   if(!delivery||closed)return;
   const projects=new Set();
   for(const r of delivery.active()){
    if(closed)break;
    if(projects.has(r.projectKey))continue;
    projects.add(r.projectKey);
    try{await delivery.tick(r.projectKey,r.id);}catch(e){if(!closed)adapters.onError?.(e);}
   }
  };
  let deliverySweeping=false;
  const screenshotTimer=screenshotTransfers?setInterval(()=>{if(!closed)void screenshotTransfers.poll(screenshotAuthorized).catch(()=>{});},10000):null;
  screenshotTimer?.unref();
  let deliveryTimer;
  if(delivery&&deliveryAdapter.background===true){
   deliveryTimer=setInterval(()=>{
    if(deliverySweeping||closed)return;deliverySweeping=true;
    void sweepDelivery().catch(e=>adapters.onError?.(e)).finally(()=>{deliverySweeping=false;});
   },intervalMs);
   deliveryTimer.unref();
  }
  const observer=adapters.openclawExecutionWatch;
  observer?.start((project,row)=>{if(!closed)behavior.record(project,{eventKey:'openclaw:'+row.state+':'+row.operationId,actorKind:'system',actorId:'openclaw',action:'execution.watch_issue',outcome:['failed','timed_out','stopped'].includes(row.state)?'failed':row.state==='blocked'?'blocked':'uncertain',targetId:row.operationId,source:'local'});});
  const ensure=()=>{if(closed)throw new Error('team_service_closed');};
  const authorizeCreationProject=async p=>{ensure();const allowed=(await adapters.policy(p))?.authorized===true;ensure();return allowed;};
  const authorizeCreationScope=async(p,row)=>await authorizeCreationProject(p)&&chatRegistry.listProjects().some(m=>m.project_key===p&&m.provider_project_id===row.project_id);
  const creationClient=adapters.creationClient;
  const creationRecovery=creationClient?createTeamCreationRecovery({store:chatCreations,client:creationClient,authorizeScope:authorizeCreationScope}):null;
  const creationEnrollment=creationClient?createTeamCreationEnrollment({store:chatCreations,members,client:creationClient,enrollment:chatEnrollment,authorizeProject:authorizeCreationProject}):null;
  const creationStart=creationClient&&adapters.employeeChatCreator?createTeamSessionCreation({
   store:chatCreations,members,creator:adapters.employeeChatCreator,inspection:creationClient,
   authorizeScope:async(p,row)=>await authorizeCreationScope(p,row)&&
    (await adapters.policy(p))?.allowEmployeeChatCreation===true
  }):null;
  const ordinaryCreation=ordinaryConfig?.creationTarget?createTeamOrdinaryChromeCreation({store:chatCreations,members,resolveTarget:ordinaryConfig.creationTarget,clientFor:ordinaryConfig.creationClient,
   authorizeScope:async(p,row)=>{if(!await authorizeCreationScope(p,row)||(await adapters.policy(p))?.allowEmployeeChatCreation!==true)return false;const pin=ordinaryConfig.creationTarget({projectKey:p,projectId:row.project_id,accountId:row.account_id});return !!pin&&(!row.creationTransport||row.creationTransport.kind==='ordinary_chrome'&&row.creationTransport.nodeId===pin.nodeId&&row.creationTransport.profileId===pin.profileId);},
   verifyMembership:async(pin,conversation,r)=>r?.conversationId===conversation&&r.profileId===pin.profileId&&r.projectId===pin.projectId&&r.dispatchAuthorized===false&&r.openMembershipObserved===true&&Number.isSafeInteger(r.membershipObservedAt)&&r.membershipObservedAt<=Date.now()&&Date.now()-r.membershipObservedAt<=30000,
   enrollment:chatEnrollment}):null;
  function creationOperations(p,row){
   if(row.creationTransport?.kind==='ordinary_chrome'){
    if(!ordinaryCreation)throw Error('ordinary_creation_provider_unconfigured');
    return {start:ordinaryCreation.start,recover:ordinaryCreation.recover,enroll:ordinaryCreation.enroll,accountId:row.account_id,ordinary:true};
   }
   const pin=members.enrollmentNode(p,row.member_id,row.generation);
   if(!pin)return {recover:creationRecovery,enroll:creationEnrollment,start:creationStart,client:creationClient,accountId:row.account_id};
   if(pin.projectId!==row.project_id||row.account_id&&pin.accountId!==row.account_id)throw Error('pinned_enrollment_scope_changed');
   const kit=nodeEnrollment(p,pin),authorizeScope=async(project,row)=>await authorizeCreationScope(project,row)&&row.account_id===pin.accountId&&row.project_id===pin.projectId&&(await adapters.policy(project))?.allowEmployeeChatCreation===true;
   return {accountId:pin.accountId,client:kit.client,
    recover:createTeamCreationRecovery({store:chatCreations,client:kit.client,authorizeScope}),
    enroll:createTeamCreationEnrollment({store:chatCreations,members,client:kit.client,enrollment:chatEnrollment,authorizeProject:authorizeCreationProject}),
    start:createTeamSessionCreation({store:chatCreations,members,creator:kit.employeeChatCreator,inspection:kit.client,authorizeScope})};
  }
  const creationSummary=r=>({requestId:r.request_id,memberId:r.member_id,generation:r.generation,state:r.state,updatedAt:r.updated_at,...(r.creationTransport?.kind==='ordinary_chrome'?{transport:'ordinary_chrome',profileId:r.creationTransport.profileId,nodeId:r.creationTransport.nodeId}:{}),...(r.verifiedInstant?{verifiedInstant:true,actualModel:r.actualModel}:{} ),...(r.continuation?{continuation:r.continuation,continuationCheckedAt:r.continuationCheckedAt}:{}),...(r.reconciliationReason?{reconciliationReason:r.reconciliationReason,reconciliationCheckedAt:r.reconciliationCheckedAt}:{})});
  const advancingEnrollment=new Map();
  const requireCreation=async(p,id)=>{if(!await authorizeCreationProject(p))throw Error('project_not_authorized');if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id))throw Error('invalid_creation_request');const row=chatCreations.get(p,id);if(!await authorizeCreationScope(p,row))throw Error('creation_scope_not_authorized');return row;};
  function chatRegistryScope(projectKey,memberId,expectedGeneration){
     const m=members.get(projectKey,memberId);
     const chatId=m?.session_key,reg=chatId&&chatRegistry.get(projectKey,chatId),verification=chatId&&chatRegistry.verification(projectKey,chatId);
     const projectId=chatRegistry.listProjects().find(p=>p.project_key===projectKey)?.provider_project_id;
     if(!chatId||!projectId||m.state==='retired'||m.generation!==expectedGeneration||reg?.member_id!==memberId||
       reg?.generation!==expectedGeneration||verification?.generation!==expectedGeneration)return null;
     const scope={projectKey,memberId,generation:expectedGeneration,conversationId:chatId,projectId,accountId:verification.account_id};
     const selected=pilotRoute&&(fixtureSelected(scope)||explicitlySelected(scope))?routeSelection.pin(projectKey,memberId,expectedGeneration):null;
     const ordinary=ordinaryAssigned(scope),linked=createdPin(scope),ordinaryProfile=linked?ordinaryConfig.creationOptions(scope.projectKey,scope.projectId).find(p=>p.profileId===linked.profileId&&p.nodeId===linked.nodeId):ordinarySelection?.selected(scope);
     if(ordinary)return {...scope,writerNodeId:ordinaryProfile?.nodeId??null,route:ordinaryProfile?'ordinary_chrome':'ordinary_selection_required',ordinaryProfile:ordinaryProfile??null,...(linked?{creationRequestId:linked.creationRequestId,creationPayloadHash:linked.creationPayloadHash}:{}),state:m.state};
     return {...scope,writerNodeId:selected?.nodeId??nodeDirectory?.defaultNodeForAccount?.(scope.accountId)??null,route:selected?'selected':'default',state:m.state};
  }
  // Read at most one registered candidate per node. Scope is the currently
  // authorized project. Never expose a Chat, account, or job ID in health.
  async function observeOrdinaryProfileSignals(projectKey){
   if(!ordinaryConfig)return [];
   const projectId=chatRegistry.listProjects().find(p=>p.project_key===projectKey)?.provider_project_id;
   const scopes=[];for(const m of members.list(projectKey)){if(!m.session_key||m.state==='retired')continue;try{const scope=chatRegistryScope(projectKey,m.id,m.generation);if(scope)scopes.push(scope);}catch{}}
   return readOrdinaryHealth({projectKey,projectId,scopes,currentScope:chatRegistryScope});
  }
  const writeSignalCache=new Map();
  async function observeNodeWriteSignals(projectKey,snapshot){
   if(!snapshot||typeof nodeDirectory?.writeSignal!=='function')return snapshot;
   const candidates=new Map();
   for(const m of members.list(projectKey)){
    if(!m.session_key||m.state==='retired')continue;
    let scope;try{scope=chatRegistryScope(projectKey,m.id,m.generation);}catch{continue;}
    if(scope?.writerNodeId&&scope.route!=='ordinary_chrome'&&scope.route!=='ordinary_selection_required'&&!candidates.has(scope.writerNodeId))candidates.set(scope.writerNodeId,scope);
   }
   const nodes=await Promise.all((snapshot.nodes??[]).map(async n=>{
    const s=candidates.get(n.id);
    const sessionFault=n.state==='account_unverified'&&['browser_session_error','cdp_disconnected'].includes(n.reason);
    if((n.state!=='verified'&&!sessionFault)||!s)return n;
    const key=JSON.stringify([projectKey,n.id,s.memberId,s.generation,s.conversationId]);
    let cached=writeSignalCache.get(key);
    if(!cached||Date.now()-cached.at>=10000){
     const promise=nodeDirectory.writeSignal(n.id,{accountId:s.accountId,projectId:s.projectId,chatId:s.conversationId}).catch(()=>({writeState:'unverified'}));
     cached={at:Date.now(),promise};writeSignalCache.set(key,cached);if(writeSignalCache.size>80)writeSignalCache.delete(writeSignalCache.keys().next().value);
    }
    const proof=await cached.promise;let fresh;try{fresh=chatRegistryScope(projectKey,s.memberId,s.generation);}catch{return n;}
    if(JSON.stringify(fresh)!==JSON.stringify(s))return n;
    return {...n,writeState:sessionFault&&proof?.writeState!=='reconciliation_required'?'unverified':proof?.writeState??'unverified'};
   }));return {...snapshot,nodes};
  }
  let primaryProbe=null,primaryLatest=null;
  function publishPrimary(s){
   const observation={primary:primaryProviderSignal(s),at:Date.now()};
   primaryLatest=observation;return observation.primary;
  }
  function readPrimaryProviderSignal(projectKey){
   if(primaryLatest&&Date.now()-primaryLatest.at<4000)return Promise.resolve(primaryLatest.primary);
   if(primaryProbe)return primaryProbe;
   const prior=primaryLatest;
   primaryProbe=Promise.resolve().then(()=>adapters.chatdockStatus?.(projectKey,{includeDiagnostics:false})).then(s=>{
    // An explicit, completed detailed check supersedes an older passive probe.
    if(primaryLatest!==prior)return primaryLatest.primary;
    return publishPrimary(s);
   }).finally(()=>{primaryProbe=null;});
   return primaryProbe;
  }
  function primaryProviderSignal(s){
   if(!s)return {state:'unknown'};
   if(!s.configured)return {state:'unconfigured'};
   if(!s.reachable)return {state:'unreachable',reason:s.reason==='authorization_failed'?'authorization_failed':'connection_failed'};
   if(!s.compatible)return {state:'incompatible'};
   if(s.accountsChecked!==true)return {state:'account_unverified',reason:'account_check_unknown'};
   return {state:s.ready===true?'verified':'not_ready'};
  }
  const successionEnabled=policy=>!!(ownerWorkChat&&employeeInitialization&&creationStart&&policy?.authorized===true&&
   policy.requireOnboarding===true&&policy.allowEmployeeChatCreation===true&&policy.allowEmployeeInitialization===true&&
   policy.allowOwnerWorkChat===true&&policy.allowLeadSuccession===true);
  const succession=createLeadSuccession({
   store:open(openLeadSuccessions,'lead-successions'),members,visibleTasks,execution,chat:ownerWorkChat,
   creations:chatCreations,registered:chatRegistryScope,inspectCheckpoint,closed:()=>closed,
   ready:(p,m)=>onboardingReceipts.ready(p,m.id,m.generation,roleProfiles.get(p,m.role)?.revision??0),
   allowed:async p=>projectTypes.typeOf(p)==='development'&&successionEnabled(await adapters.policy(p)),
   recruit:(p,{role,...input})=>service.recruitTalent(p,{...input,template:{role,builtin:true}}),
   unsettled:(p,id)=>dispatches.unsettled(p).some(d=>d.member_id===id),
   createChat:(p,input)=>service.createEmployeeChat(p,input)
  });
  function drainBlockers(p){
   const result=new Map(),add=(kind,count)=>{if(count>0)result.set(kind,count);};
   const current=members.list(p);
   add('employee',current.filter(m=>execution.active(p,m.id)||m.task_id!==null&&m.task_id!==undefined||['working','waiting','handoff_pending','replacement_pending'].includes(m.state)).length);
   add('dispatch',dispatches.unsettled(p).length);
   add('provider',nodeLeases?.activeForProject(p).length??0);
   add('enrollment',chatCreations.list(p).filter(r=>['reserved','submitting','uncertain','acknowledged'].includes(r.state)).length);
   add('succession',succession.list(p).filter(r=>!['received','cancelled','failed'].includes(r.state)).length);
   add('delivery',delivery?.active().filter(r=>r.projectKey===p).length??0);
   add('roleMerge',roleMergeStore.active(p)?1:0);
   add('scheduler',runtime.status(p).inFlight?1:0);
   add('projectSetup',Number(localProjectSetupPending.has(p))+Number(chatProjectProvisionPending.has(p)));
   if(secretary?.isEnabled(p))add('assistant',secretary.activeCount(p));
   return [...result].map(([kind,count])=>({kind,count}));
  }
  async function readWorkState(p){const row=workState.read(p);return {...row,blockers:row.state==='draining'?drainBlockers(p):[]};}
  async function settleWorkState(p){
   const row=workState.read(p);if(row.state!=='draining')return row;
   if((await adapters.policy(p))?.authorized!==true||closed)return row;
   const blockers=drainBlockers(p);if(closed)return row;
   return workState.settle(p,row.revision,blockers);
  }
  let workStateSweeping=false;
  const workStateTimer=setInterval(async()=>{if(closed||workStateSweeping)return;workStateSweeping=true;
   try{for(const p of workState.draining())await settleWorkState(p);}catch(e){adapters.onError?.(e);}finally{workStateSweeping=false;}},Math.min(5000,intervalMs));workStateTimer.unref?.();
  const roleMergeStore=open(openRoleMerge,'role-merge');
  const roleMerge=ownerWorkChat?createTeamRoleMerge({store:roleMergeStore,members,tasks,documents:projectDocuments,chat:ownerWorkChat,policy:adapters.policy,allowNew:workState.allowsNew,
   ready:async(p,m)=>onboardingReceipts.ready(p,m.id,m.generation,roleProfiles.get(p,m.role)?.revision??0)&&await ownerWorkChat.availability(p,m.id,m.generation)===true,
   localBlockers:(p,o)=>{const rows=[];for(const source of o.sources){
    const m=members.get(p,source.id);
    if(!['idle','unbound'].includes(m.state)||m.task_id||m.dispatch_id||execution.active(p,m.id)||dispatches.unsettled(p).some(d=>d.member_id===m.id))rows.push({memberId:m.id,reason:'active_task_or_response'});
    if(tasks.list(p).some(t=>!['completed','cancelled'].includes(t.state)&&(t.memberId===m.id||t.hierarchicalPlan?.memberId===m.id))||planReview.list(p).some(plan=>(plan.nodes??[]).some(n=>n.memberId===m.id)))rows.push({memberId:m.id,reason:'plan_reassignment_required'});
    if(mailbox.inbox(p,m.id,{limit:1}).length||waits.list(p).some(w=>w.waiter===m.id&&w.generation===m.generation&&w.state==='waiting'))rows.push({memberId:m.id,reason:'pending_messages'});
    if(workspaces.list(p).some(w=>w.member_id===m.id&&w.generation===m.generation&&!['released','cancelled'].includes(w.state))||logical.hasLiveEmployeeEnvironment(p,m.id,m.generation)||grants.list(p).some(g=>g.kind==='session'&&g.subject===m.id+':'+m.generation&&g.capabilities?.length))rows.push({memberId:m.id,reason:'workspace_or_capability'});
    if(m.session_key&&nodeLeases?.activeForConversation(m.session_key))rows.push({memberId:m.id,reason:'provider_receipt_pending'});
   }return rows;},
   verifyRevoked:typeof adapters.verifyEmployeeAccessRevoked==='function'?async(p,m,signoffId)=>m.session_key===null||await adapters.verifyEmployeeAccessRevoked({projectKey:p,memberId:m.id,generation:m.generation,sessionKey:m.session_key,signoffId},stores)===true:undefined,
   retireBatch:(p,args)=>members.retireMergeBatch(p,args),readRetirementReceipt:(p,id)=>members.mergeReceipt(p,id)
  }):null;
  const requireRoleMerge=()=>{ensure();if(!roleMerge)throw Error('role_merge_unavailable');return roleMerge;};
  const service={
   stores,authorizeCapability,
   async roleMergePreview(p,args){return requireRoleMerge().preview(p,args);},
   async roleMergeStatus(p){return requireRoleMerge().status(p);},
   async prepareRoleMerge(p,args){return requireRoleMerge().prepare(p,args);},
   async sendRoleMerge(p,args){return requireRoleMerge().send(p,args);},
   async finishRoleMerge(p,args){return requireRoleMerge().finalize(p,args);},
   async cancelRoleMerge(p,args){return requireRoleMerge().cancel(p,args);},
   assertProjectActionAllowed(p,action){ensure();if(newProjectWorkActions.has(action)&&!workState.allowsNew(p))throw Error('project_work_not_open');},
   async getProjectWorkState(p){ensure();if((await adapters.policy(p))?.authorized!==true)throw Error('project_not_authorized');ensure();return readWorkState(p);},
   async setProjectWorkState(p,input){ensure();if((await adapters.policy(p))?.authorized!==true)throw Error('project_not_authorized');ensure();
    const row=workState.request(p,input);if(row.state==='draining')await settleWorkState(p);
    return readWorkState(p);
   },
   async startLeadSuccession(p,input){ensure();return succession.start(p,input);},
   async projectSetupOptions(){
    ensure();if(!adapters.projectSetup)throw Error('project_setup_unavailable');
    const [result,automaticChatProject]=await Promise.all([adapters.projectSetup.options(),adapters.projectSetup.alProjects?.ready()??false]);ensure();
    const inUse=new Set(chatRegistry.listProjects().map(r=>r.provider_project_id));
    const projects=projectTypes.listProjects(),workspaces=[];
    const managed=chatRegistry.userProjects(),usedCheckouts=new Set(managed.map(p=>p.checkoutId));
    for(const project of projects){
     const definition=managed.find(x=>x.projectKey===project.projectKey);
     if(!definition&&(await adapters.policy(project.projectKey))?.authorized===true)
      workspaces.push({projectKey:project.projectKey,label:adapters.projectSetup.workspaceLabel?.(project.projectKey)??project.projectKey});
    }
    return {...result,automaticChatProject,workspaces,usedProjectShortCodes:chatRegistry.shortCodes(),checkouts:result.checkouts.filter(r=>!usedCheckouts.has(r.checkoutId)),
     chatProjects:result.chatProjects.filter(row=>!inUse.has(row.id))};
   },
   async createStandaloneProject(input){
    ensure();if(!adapters.projectSetup)throw Error('project_setup_unavailable');
    const v=validateProjectSetupInput(input),existing=chatRegistry.userProject(v.projectKey);
    if(existing){
     if(v.repository&&existing.repository?.toLowerCase()!==v.repository.toLowerCase()||existing.label!==v.label||existing.providerProjectId!==v.providerProjectId||
       v.checkoutId&&existing.checkoutId!==v.checkoutId||existing.parentProjectKey!==v.parentProjectKey||v.shortCode!=null&&existing.shortCode!==v.shortCode)
      throw Error('team_project_key_conflict');
     const stored=registerManagedProject(existing);
     return v.chatMode==='create'&&!stored.providerProjectId?{...stored,chatProvision:await runStandaloneChatProvision(stored.projectKey)}:stored;
    }
    if(v.chatMode==='create'&&!adapters.projectSetup.alProjects)throw Error('automatic_chat_project_unavailable');
    if(v.parentProjectKey&&(!(await adapters.policy(v.parentProjectKey))?.authorized||
       !projectTypes.listProjects().some(row=>row.projectKey===v.parentProjectKey)||
       chatRegistry.userProject(v.parentProjectKey)))
     throw Error('team_workspace_not_available');
    if(projectTypes.listProjects().some(r=>r.projectKey.toLowerCase()===v.projectKey))
     throw Error('team_project_key_conflict');
    if(v.providerProjectId&&chatRegistry.listProjects().some(r=>r.provider_project_id===v.providerProjectId))
     throw Error('team_chat_project_already_registered');
    if(v.shortCode&&chatRegistry.shortCodeTaken(v.shortCode))throw Error('team_project_short_code_conflict');
    const keys=['project:'+v.projectKey,...(v.providerProjectId?['provider:'+v.providerProjectId]:[]),...(v.shortCode?['short-code:'+v.shortCode]:[])];
    if(keys.some(k=>localProjectSetupPending.has(k)))throw Error('team_project_setup_in_progress');
    keys.forEach(k=>localProjectSetupPending.add(k));
    try{
     const checked=await adapters.projectSetup.verify(v);ensure();
     const saved=registerManagedProject(chatRegistry.createUserProject(checked));
     recordBehavior(saved.projectKey,{actorKind:'operator',actorId:'operator',source:'console',action:'project.create',outcome:'completed'});
     return v.chatMode==='create'?{...saved,chatProvision:await runStandaloneChatProvision(saved.projectKey)}:saved;
    }finally{keys.forEach(k=>localProjectSetupPending.delete(k));}
   },
   async registerChatProject(projectKey,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();if(!projectTypes.listProjects().some(p=>p.projectKey===projectKey))throw Error('project_not_registered');const existing=chatRegistry.listProjects().find(p=>p.project_key===projectKey);if(existing){if(existing.provider_project_id!==input.providerProjectId||existing.title_prefix!==input.projectName)throw Error('chat_project_mapping_conflict');return existing;}return chatRegistry.registerProject({...input,projectKey});},
   async listScreenshotReviews(projectKey,principal){ensure();return screenshotReview?await screenshotReview.list(principal,projectKey):[];},
   async screenshotEvidenceRegistrationAvailable(projectKey,principal){ensure();const p=await adapters.policy(projectKey);return !!pilotEvidence&&p?.authorized===true&&p.allowEmployeeScreenshotReview===true&&await reviewConfig.authorizeOwner({projectKey,principal})===true;},
   async registerScreenshotEvidence(projectKey,args,principal){ensure();if(!await this.screenshotEvidenceRegistrationAvailable(projectKey,principal))throw Error('screenshot_review_denied');const artifact=await reviewConfig.registerEvidence(principal,{...args,projectKey});const result=await screenshotReview.prepare(principal,{projectKey,artifactId:artifact.artifactId});recordBehavior(projectKey,{actorKind:'operator',actorId:'operator',action:'screenshot.evidence',source:'console',outcome:'completed',targetId:result.reviewId});return result;},
   async prepareScreenshotReview(projectKey,args,principal){ensure();if(!screenshotReview)throw Error('screenshot_review_unavailable');return screenshotReview.prepare(principal,{...args,projectKey});},
   async decideScreenshotReview(projectKey,args,principal){ensure();if(!screenshotReview)throw Error('screenshot_review_unavailable');const result=await screenshotReview.decide(principal,{...args,projectKey});recordBehavior(projectKey,{actorKind:'operator',actorId:'operator',action:'screenshot.review',source:'console',outcome:'completed',targetId:result.reviewId});return result;},
   async submitProductRequest(projectKey,body,requestId=null){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return productRequests.create(projectKey,body,requestId);},
   async decideProductRequest(projectKey,id,decision){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();const request=productRequests.decide(projectKey,id,decision);if(request.state==='approved'&&request.task_plan){try{const created=activateApprovedProductRequest({requests:productRequests,tasks,projectKey,requestId:id,expectedRevision:request.revision});return {...request,activation:'created',taskCount:created.length};}catch{return {...request,activation:'pending_recovery'};}}return request;},
   async decideProductReport(projectKey,id,decision){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();const request=productRequests.get(projectKey,id);if(!request)throw Error('product_request_not_found');return productReports.decide(projectKey,request,tasks.list(projectKey),decision);},
   async listOwnerWorkChat(p,input){return requireOwnerWorkChat().list(p,input);},
   async readChatHandoffPackage(projectKey,{memberId,expectedGeneration,expectedDigest}){
    ensure();
    if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');
    ensure();
    const requireCard=()=>{
     const m=members.get(projectKey,memberId);
     if(m?.generation!==expectedGeneration)throw Error('chat_recovery_snapshot_changed');
     const card=makeChatRecovery(projectKey,m);
     if(card?.digest!==expectedDigest)throw Error('chat_recovery_snapshot_changed');
     return card;
    };
    const before=requireCard();
    const task=before.currentTask?visibleTasks(projectKey).find(t=>t.id===before.currentTask.id):null;
    let checkpoint=null;
    if(task)try{checkpoint=await inspectCheckpoint(projectKey,{id:task.id,expectedRevision:task.revision,reason:'handoff_gate'});}catch{}
    if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');
    ensure();const card=requireCard();
    const again=task?visibleTasks(projectKey).find(t=>t.id===task.id):null;
    if(task&&again?.revision!==task.revision)throw Error('chat_recovery_snapshot_changed');
    const workspace=checkpoint?.dispatchId?workspaces.list(projectKey).find(w=>w.task_id===task?.id&&w.dispatch_id===checkpoint.dispatchId):null;
    return assembleChatHandoff({card,task:again,workspace,checkpoint});
   },
   async prepareChatHandoffSignoff(projectKey,args){
    return makeHandoffSignoff(this.readChatHandoffPackage.bind(this)).prepare({...args,projectKey});
   },
   async verifyChatHandoffSignoff(projectKey,args){
    return makeHandoffSignoff(this.readChatHandoffPackage.bind(this)).verify({...args,projectKey});
   },
   async inspectChatHandoffSwitch(projectKey,args){
    const signoff=makeHandoffSignoff(this.readChatHandoffPackage.bind(this));
    const snapshot=await signoff.inspect({...args,projectKey});
    const scope=snapshot.scope,client=adapters.ownerWorkChat.client;
    const p=await adapters.policy(projectKey);
    if(p?.authorized!==true||p.allowOwnerWorkChat!==true)throw Error('project_not_authorized');
    const policy=p.allowEmployeeChatReplacement===true&&p.requireOnboarding===true&&p.allowEmployeeInitialization===true&&!!employeeInitialization;
    const hasRevocationVerifier=typeof adapters.verifyEmployeeAccessRevoked==='function';
    const observe=async chat=>{
     if(typeof client.activeJob!=='function')return 'unknown';
     const r=await client.activeJob(scope.accountId,chat).catch(()=>null);
     return r?.runtime?.conversationId===chat&&r.runtime.matchesConversation===true?inspectProviderActivity(r):'unknown';
    };
    const [oldActivity,newActivity,oldAccess]=await Promise.all([
     observe(scope.sourceChatId),observe(scope.targetChatId),
     policy&&hasRevocationVerifier?Promise.resolve().then(()=>adapters.verifyEmployeeAccessRevoked({
      projectKey,memberId:scope.memberId,generation:scope.generation,sessionKey:scope.sourceChatId,signoffId:args.signoffId
     },stores)).then(v=>typeof v==='boolean'?v:null).catch(()=>null):null
    ]);
    const fresh=await signoff.inspect({...args,projectKey});
    const finalPolicy=await adapters.policy(projectKey);ensure();
    if(finalPolicy?.authorized!==true||finalPolicy.allowOwnerWorkChat!==true)throw Error('project_not_authorized');
    const m=members.get(projectKey,scope.memberId);
    const scopeFresh=m?.session_key===scope.sourceChatId&&m.generation===scope.generation&&
     ['projectKey','memberId','generation','accountId','providerProjectId','sourceChatId','targetChatId'].every(k=>fresh.scope[k]===scope[k]);
    const localWork=scopeFresh&&!m.task_id&&!m.dispatch_id&&!execution.active(projectKey,m.id)&&
     !dispatches.unsettled(projectKey).some(d=>d.member_id===m.id)&&
     !waits.list(projectKey).some(w=>w.waiter===m.id&&w.generation===m.generation&&w.state==='waiting')&&
     !workspaces.list(projectKey).some(w=>w.member_id===m.id&&w.generation===m.generation&&!['released','cancelled'].includes(w.state));
    return {projectKey,memberId:scope.memberId,generation:scope.generation,packageDigest:args.packageDigest,
     ...(fresh.signoff&&scopeFresh?{fenceScope:{accountId:scope.accountId,projectId:scope.providerProjectId,conversationId:scope.sourceChatId,
      generation:scope.generation,operationId:args.signoffId}}:{}),
     ...assessChatSwitchReadiness({source:true,generation:scope.generation,signoff:snapshot.signoff&&fresh.signoff,
      policy:policy&&finalPolicy.allowEmployeeChatReplacement===true&&finalPolicy.requireOnboarding===true&&finalPolicy.allowEmployeeInitialization===true,
      hasRevocationVerifier,oldAccess,oldActivity,newActivity,localWork,memberState:m?.state,scopeFresh})};
   },
   async stageSignedChatHandoff(projectKey,args){
    ensure();
    const policy=await adapters.policy(projectKey);ensure();
    if(policy?.authorized!==true||policy.allowEmployeeChatReplacement!==true||policy.requireOnboarding!==true||
     policy.allowEmployeeInitialization!==true||typeof adapters.verifyEmployeeAccessRevoked!=='function'||!employeeInitialization)
     throw Error('signed_chat_stage_disabled');
    const target=parseChatGPTSessionUrl(args.targetUrl);
    return makeSignedChatSwitch(this).stage({...args,projectKey,targetChatId:target.chatId});
   },
   async confirmChatRecoveryReview(projectKey,{memberId,expectedGeneration,expectedDigest}){
    ensure();
    if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');
    ensure();const m=members.get(projectKey,memberId);
    if(!m||m.generation!==expectedGeneration)throw Error('chat_recovery_snapshot_changed');
    return chatRecoveryReviews.confirm(makeChatRecovery(projectKey,m),expectedDigest);
   },
   async sendOwnerWorkChat(p,input){return requireOwnerWorkChat().send(p,input);},
   async sendOwnerWorkChatAttachments(p,input){return requireOwnerWorkChat().sendAttachments(p,input);},
   async reconcileOwnerWorkChat(p,input){return requireOwnerWorkChat().reconcile(p,input);},
   async promoteOwnerWorkChatToRequest(p,input){
    const body=await requireOwnerWorkChat().promotionSource(p,input);
    ensure();if(await ownerLeadAllowed(p)!==true)throw Error('owner_chat_promotion_not_allowed');
    return productRequests.promoteChat(p,input.messageId,body);
   },
   async sendOwnerLeadProposal(p,args){ensure();if(!ownerLeadProposal)throw Error('lead_provider_not_configured');return ownerLeadProposal.send(p,args);},
   async reviewOwnerLeadProposal(p,args){ensure();if(!ownerLeadProposal)throw Error('lead_provider_not_configured');return ownerLeadProposal.reviewObserved(p,args);},
   async reconcileOwnerLeadProposal(p,args){ensure();if(!ownerLeadProposal)throw Error('lead_provider_not_configured');return ownerLeadProposal.reconcile(p,args);},
   async answerOwnerLeadClarification(p,{id,expectedRevision,body}){
    ensure();if(await ownerLeadAllowed(p)!==true)throw Error('owner_proposal_denied');
    ensure();return productRequests.answerClarification(p,id,{expectedRevision,body});
   },
   async beginAutonomousDelivery(projectKey,args){
    ensure();if(!delivery)throw Error('delivery_adapter_unavailable');
    const queued=await delivery.enqueue(projectKey,args);ensure();
    if(deliveryAdapter.background===true)return queued;
    return delivery.tick(projectKey,args.id);
   },
   async readAutonomousDelivery(projectKey,id){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    return delivery?.status(projectKey,id)??null;
   },
   async stageFinalizedTaskPlan(projectKey,args){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    const exact=planReview.finalized(projectKey,args);
    const result=tasks.hierarchical.stage(projectKey,exact,n=>validPlanAssignee(projectKey,n));
    return {taskCount:result.tasks.length,state:result.tasks.every(t=>t.executionHold===false)?'released':'staged',replayed:result.replayed};
   },
   async releaseFinalizedTaskPlan(projectKey,args){
    ensure();const policy=await adapters.policy(projectKey);ensure();
    if(policy?.authorized!==true||policy.allowHierarchicalPlanExecution!==true)throw Error('hierarchical_execution_disabled');
    if(args.confirm!==true)throw Error('hierarchical_execution_confirmation_required');
    const {phaseId}=args;
    if(phaseId!==undefined&&(typeof phaseId!=='string'||!phaseId))throw Error('invalid_release_phase');
    const scope=policy.hierarchicalPhaseScope;
    if((phaseId!==undefined||scope!==undefined)&&
       (!scope||scope.requestId!==args.id||scope.requestRevision!==args.requestRevision||
        scope.version!==args.version||!Array.isArray(scope.phaseIds)||!scope.phaseIds.includes(phaseId)||
        phaseId===undefined))throw Error('hierarchical_phase_not_authorized');
    const exact=planReview.finalized(projectKey,args);
    const result=tasks.hierarchical.release(projectKey,exact,n=>validPlanAssignee(projectKey,n)&&
     (policy.requireOnboarding!==true||onboardingReceipts.ready(projectKey,n.memberId,n.generation,roleProfiles.get(projectKey,n.requiredRole)?.revision??0)),{phaseId});
    return {taskCount:result.tasks.length,state:'released',replayed:result.replayed,...(phaseId===undefined?{}:{phaseId})};
   },
   async activateProductRequest(projectKey,id,expectedRevision){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();const created=activateApprovedProductRequest({requests:productRequests,tasks,projectKey,requestId:id,expectedRevision});return {activation:'created',taskCount:created.length};},
   async readEmployeeBindingHealth(projectKey){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    if(!adapters.employeeBindingHealth)return {projectKey,checkedAt:Date.now(),members:[]};
    const result=await adapters.employeeBindingHealth(projectKey,stores);ensure();
    const routed=await Promise.all(result.members.map(async row=>{
     const m=members.get(projectKey,row.memberId);
     if(ordinaryCreationRow({projectKey,memberId:row.memberId,generation:row.generation})){
      const scope=chatRegistryScope(projectKey,row.memberId,row.generation),pin=scope&&createdPin(scope);
      const observation=pin&&ordinaryConfig?.inspectCreatedBinding?await ordinaryConfig.inspectCreatedBinding(pin):{verified:!!pin&&await ordinaryConfig?.inspectCreatedMembership?.(pin)===true,observedTitle:null};
      const verified=observation?.verified===true;
      ensure();const fresh=chatRegistryScope(projectKey,row.memberId,row.generation),again=fresh&&createdPin(fresh);
      if(!fresh||fresh.conversationId!==m.session_key||fresh.generation!==row.generation)return null;
      const exact=pin&&again&&Object.keys(pin).every(k=>pin[k]===again[k]);
      const desired=chatRegistry.get(projectKey,m.session_key)?.desired_title??null,observed=verified&&exact?observation.observedTitle??null:null;
      return {...row,state:verified&&exact?'verified':'unverified',sessionTitle:{state:desired&&observed?(desired===observed?'confirmed':'differs'):'unverified',desired,observed}};
     }
     const pin=members.enrollmentNode(projectKey,row.memberId,row.generation);
     if(!pin)return row;
     const proof=await nodeDirectory?.enrollmentBindingHealth?.(pin,m.session_key);
     ensure();const now=members.get(projectKey,row.memberId);
     if(now.generation!==row.generation||now.session_key!==m.session_key)return null;
     const desired=chatRegistry.get(projectKey,m.session_key)?.desired_title??null,observed=proof?.title??null;
     return {...row,state:proof?.state??'unverified',sessionTitle:{state:desired&&observed?(desired===observed?'confirmed':'differs'):'unverified',desired,observed}};
    }));return {...result,members:routed.filter(Boolean)};},
   async employeeOrdinaryProfileOptions(p,args){ensure();if(!ordinarySelection)throw Error('ordinary_profile_unconfigured');return ordinarySelection.options(p,args);},
   async saveEmployeeOrdinaryProfile(p,args){ensure();if(!ordinarySelection)throw Error('ordinary_profile_unconfigured');return ordinarySelection.save(p,args);},
   async employeeProviderNodeOptions(p,args){
    ensure();if(!await canUseNodeSelection(p))throw Error('provider_node_scope_denied');
    ensure();const result=await nodeSelection.options(p,args),pin=members.enrollmentNode(p,args.memberId,args.expectedGeneration);
    if(result.selected.state==='unselected'&&pin)result.selected={...result.selected,nodeId:pin.nodeId,nodeLabel:nodeDirectory?.nodeLabel?.(pin.nodeId)??pin.nodeId,state:'enrollment_bound',workChatEnabled:true};
    return {...result,enrollmentNodeId:pin?.nodeId??null};
   },
   async saveEmployeeProviderNode(p,args){
    ensure();if(!await canUseNodeSelection(p))throw Error('provider_node_scope_denied');
    ensure();const scope=chatRegistryScope(p,args.memberId,args.expectedGeneration);if(scope&&ordinaryAssigned(scope))throw Error('ordinary_profile_route_assigned');return nodeSelection.save(p,args,async()=>{ensure();return canUseNodeSelection(p);});
   },
   async renamePilotProviderNode(p,{nodeId,label}){
    ensure();if(!await canUseNodeSelection(p))throw Error('provider_node_scope_denied');
    ensure();return nodeSelection.rename(nodeId,label,async()=>{ensure();return canUseNodeSelection(p);});
   },
   async browserBindingDisplayRows(labels=new Map()){
    ensure();const projects=[];
    for(const p of projectTypes.listProjects()){
     if((await adapters.policy(p.projectKey))?.authorized!==true)continue;
     projects.push({projectKey:p.projectKey,label:chatRegistry.userProject(p.projectKey)?.label??labels.get(p.projectKey)??p.projectKey});
    }
    const health=await nodeDirectory?.snapshot?.();ensure();
    const named=nodeSelection&&health?nodeSelection.labelSnapshot(health):health;
    // Recheck project authorization after the asynchronous health observation.
    const authorized=[];
    for(const p of projects)if((await adapters.policy(p.projectKey))?.authorized===true)authorized.push(p);
    ensure();
    return projectBrowserBindingRows({projects:authorized,members:p=>members.list(p),scope:chatRegistryScope,
     health:named,nodeLabel:id=>named?.nodes?.find(n=>n.id===id)?.label??nodeDirectory?.nodeLabel?.(id),
     busy:(p,id)=>!!execution.active(p,id)});
   },
   async listRegisteredEmployeeChats(projectKey){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    return members.list(projectKey).flatMap(m=>{
     let scope;try{scope=chatRegistryScope(projectKey,m.id,m.generation);}catch{return [];}
     if(!scope)return [];
     const label=scope.writerNodeId?nodeSelection?.labelSnapshot({nodes:[{id:scope.writerNodeId,label:nodeDirectory?.nodeLabel?.(scope.writerNodeId)}]})?.nodes[0]?.label??nodeDirectory?.nodeLabel?.(scope.writerNodeId):null;
     return [{memberId:m.id,generation:m.generation,name:m.name,writerNodeLabel:scope.ordinaryProfile?.nodeLabel??label,profileLabel:scope.ordinaryProfile?.profileLabel??null,route:scope.route,localBusy:!!execution.active(projectKey,m.id)}];
    });
   },
   async readEmployeeChatRegistry(projectKey,{memberId,expectedGeneration}){
    const permitted=async()=>!closed&&(await adapters.policy(projectKey))?.authorized===true;
    if(!await permitted())throw Error('project_not_authorized');
    const initial=chatRegistryScope(projectKey,memberId,expectedGeneration);
    if(!initial)return {projectKey,memberId,generation:expectedGeneration,state:'unverified',nodes:[]};
    const ordinary=initial.route==='ordinary_chrome'||initial.route==='ordinary_selection_required';
    const ordinaryOptions=ordinary?await ordinarySelection.options(projectKey,{memberId,expectedGeneration}):null;
    const observed=ordinary?ordinaryOptions.profiles.map(p=>({id:p.nodeId,profileId:p.profileId,label:p.nodeLabel+' · '+p.profileLabel,connection:p.connection==='connected'?'verified':'unknown',scope:p.eligible?'catalog_observed':'not_bound',activity:'unknown',selected:p.profileId===ordinaryOptions.selected?.profileId,checkedAt:Date.now()})):await nodeDirectory?.observeRegisteredChat?.({projectId:initial.projectId,chatId:initial.conversationId,accountId:initial.accountId})??[];
    if(!await permitted())throw Error('project_not_authorized');
    const fresh=chatRegistryScope(projectKey,memberId,expectedGeneration);
    if(JSON.stringify(initial)!==JSON.stringify(fresh))return {projectKey,memberId,generation:expectedGeneration,state:'changed',nodes:[]};
    const rows=ordinary?observed:nodeSelection?.labelSnapshot({nodes:observed}).nodes??observed;
    return {projectKey,memberId,generation:expectedGeneration,state:'registered',writerNodeId:fresh.writerNodeId,
      route:fresh.route,ordinaryProfile:fresh.ordinaryProfile??null,localBusy:!!execution.active(projectKey,memberId),nodes:rows};
   },
   async readProviderNodeBindingHealth(projectKey){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    const directory=adapters.providerNodeDirectory;
    const result=directory?await directory.projectBindings(projectKey,stores):{projectKey,readOnly:true,checkedAt:Date.now(),bindings:[]};
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return result;
   },
   async readProviderNodeSignals(projectKey){
    ensure();const policy=await adapters.policy(projectKey);if(policy?.authorized!==true)throw Error('project_not_authorized');ensure();
    const [snapshot,primary,ordinaryProfiles]=await Promise.all([nodeDirectory?.snapshot(),readPrimaryProviderSignal(projectKey),observeOrdinaryProfileSignals(projectKey)]);
    ensure();const observed=await observeNodeWriteSignals(projectKey,snapshot);
    if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    const nodes=nodeSelection&&observed?nodeSelection.labelSnapshot(observed):observed??{state:'unconfigured',nodes:[]};
    const primaryNode=nodeDirectory?.defaultNodeForAccount?.(policy.employeeChatAccountId),writeState=nodes.nodes?.find(n=>n.id===primaryNode)?.writeState;
    return {...nodes,ordinaryProfiles,hostMetrics:readHostMetrics(dataRoot),checkedAt:Date.now(),primary:{...primary,...(writeState?{writeState}:{})}};
   },
   async chatdockStatus(projectKey){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();const [status,providerNodes,ordinaryProfiles]=await Promise.all([adapters.chatdockStatus?.(projectKey),adapters.providerNodeDirectory?.snapshot(),observeOrdinaryProfileSignals(projectKey)]);ensure();const nodes=await observeNodeWriteSignals(projectKey,providerNodes)??{state:'unconfigured',readOnly:true,nodes:[]};const named=await canUseNodeSelection(projectKey)?nodeSelection.labelSnapshot(nodes):nodes;ensure();const policy=await adapters.policy(projectKey);if(policy?.authorized!==true)throw Error('project_not_authorized');const primaryNode=nodeDirectory?.defaultNodeForAccount?.(policy.employeeChatAccountId),writeState=named.nodes?.find(n=>n.id===primaryNode)?.writeState;return {providerNodes:{...named,ordinaryProfiles,hostMetrics:readHostMetrics(dataRoot)},checkedAt:Date.now(),primary:{...publishPrimary(status),...(writeState?{writeState}:{})},diagnostics:teamProviderDiagnosticView(status?.diagnostics),configured:status?.configured===true,reachable:status?.reachable===true,compatible:status?.compatible===true,accountsChecked:status?.accountsChecked===true,ready:status?.ready===true,verifiedCompletion:status?.verifiedCompletion===true,persistentRequestIds:status?.persistentRequestIds===true,instantSelectionSupported:status?.instantSelectionSupported===true};},
   async provisionStandaloneChatProject(p){return runStandaloneChatProvision(p);},
   async standaloneChatProjectOptions(p){
    ensure();
    if(!adapters.projectSetup||!chatRegistry.userProject(p)||(await adapters.policy(p))?.authorized!==true)
     throw Error('project_setup_unavailable');
    const items=await adapters.projectSetup.listChatProjects();ensure();
    const used=new Set(chatRegistry.listProjects().map(r=>r.provider_project_id));
    return {chatProjects:items.filter(r=>!used.has(r.id))};
   },
   async linkStandaloneChatProject(p,providerProjectId){
    ensure();
    if(!adapters.projectSetup||!chatRegistry.userProject(p)||(await adapters.policy(p))?.authorized!==true)
     throw Error('project_setup_unavailable');
    ensure();
    const existing=chatRegistry.userProject(p);
    if(existing.providerProjectId&&existing.providerProjectId!==providerProjectId)throw Error('chat_project_mapping_conflict');
    const verified=await adapters.projectSetup.verifyChatProject(providerProjectId);ensure();
    if((await adapters.policy(p))?.authorized!==true)throw Error('project_setup_unavailable');
    ensure();
    const result=chatRegistry.linkUserProjectChat(p,verified);registerManagedProject(result);
    return {projectKey:p,providerProjectId:result.providerProjectId,providerProjectName:verified.name,leadBound:false};
   },
   async getChatProject(projectKey){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();const p=chatRegistry.listProjects().find(p=>p.project_key===projectKey);return p?{providerProjectId:p.provider_project_id,projectName:p.title_prefix,providerProjectName:p.provider_project_name??null}:null;},
   async listChatDockProfiles(projectKey){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return {profiles:(await adapters.listChatDockProfiles?.()??[]).filter(a=>typeof a.id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(a.id)).map(a=>({id:a.id,name:typeof a.name==='string'?a.name.slice(0,120):'SessionProfile'}))};},
   async inspectEmployeeChat(projectKey,{chatId,accountId}){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();const chat=chatRegistry.get(projectKey,chatId),mapping=chatRegistry.listProjects().find(p=>p.project_key===projectKey);if(!chat||!mapping)throw Error('chat_not_registered');if(chatCreations.list(projectKey).some(r=>r.conversation_id===chatId&&r.creationTransport?.kind==='ordinary_chrome'))throw Error('ordinary_creation_route_required');const member=members.get(projectKey,chat.member_id);if(member.generation+1!==chat.generation||member.state!=='unbound')throw Error('stale_enrollment');if(typeof accountId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(accountId))throw Error('invalid_profile_id');const result=await adapters.inspectEmployeeChat?.({accountId,projectId:mapping.provider_project_id,conversationId:chat.chat_id});ensure();const current=members.get(projectKey,chat.member_id);if(current.generation+1!==chat.generation||current.state!=='unbound')throw Error('stale_enrollment');const verified=result?.verified===true&&result.accountId===accountId&&result.projectId===mapping.provider_project_id&&result.conversationId===chat.chat_id;if(verified)chatRegistry.recordVerification(projectKey,chatId,{accountId,generation:chat.generation,verifiedAt:Date.now()});else chatRegistry.clearVerification(projectKey,chatId);return {chatId,memberId:chat.member_id,verified,activity:['idle','busy'].includes(result?.activity)?result.activity:'unknown',reason:result?.reason??null,enrollment:inspectEnrollmentReadiness({member:current,chat,observation:chatRegistry.verification(projectKey,chatId),transportAvailable:!!sessionBindingVerifier}),bindingActivated:false};},
   async prepareEmployeeChat(projectKey,input){ensure();return chatEnrollment.prepare(projectKey,input);},
   async createEmployeeChat(projectKey,{memberId,expectedGeneration,continueEnrollment=false,profileId=null}){
    ensure();if(members.signedStage(projectKey,memberId,expectedGeneration-1))throw Error('signed_chat_target_already_registered');
    ensure();const policy=await adapters.policy(projectKey);ensure();
    if(policy?.authorized!==true||policy.allowEmployeeChatCreation!==true)
     throw Error('employee_chat_creation_disabled');
    const mapping=chatRegistry.listProjects().find(p=>p.project_key===projectKey);
    if(!mapping)throw Error('employee_chat_scope_not_configured');
    const previous=chatCreations.list(projectKey).find(r=>r.member_id===memberId&&r.generation===expectedGeneration+1);
    if(previous?.creationTransport?.kind==='ordinary_chrome'){
     if(profileId!==null&&profileId!==previous.account_id)throw Error('creation_transport_conflict');
     const ops=creationOperations(projectKey,previous);
     if(previous.state==='reserved')return creationSummary(await ops.start({projectKey,memberId,expectedGeneration,accountId:previous.account_id,projectId:previous.project_id,continueEnrollment}));
     return creationSummary(await ops.recover(projectKey,previous.request_id));
    }
    if(ordinaryConfig?.hasCreationScope?.(projectKey)){
     if(previous)throw Error('legacy_creation_transport_pinned');
     const target=ordinaryConfig.creationTarget({projectKey,projectId:mapping.provider_project_id,accountId:profileId});
     if(!ordinaryCreation||!target)throw Error('ordinary_creation_profile_required');
     if(members.enrollmentNode(projectKey,memberId,expectedGeneration+1))throw Error('legacy_enrollment_node_pinned');
     return creationSummary(await ordinaryCreation.start({projectKey,memberId,expectedGeneration,accountId:target.profileId,projectId:target.projectId,continueEnrollment}));
    }
    if(profileId!==null||!creationStart||typeof policy.employeeChatAccountId!=='string')throw Error('employee_chat_scope_not_configured');
    const pin=members.enrollmentNode(projectKey,memberId,expectedGeneration+1);
    const ops=creationOperations(projectKey,{member_id:memberId,generation:expectedGeneration+1,project_id:mapping.provider_project_id,account_id:pin?.accountId??policy.employeeChatAccountId});
    return creationSummary(await ops.start({projectKey,memberId,expectedGeneration,accountId:ops.accountId,projectId:mapping.provider_project_id,continueEnrollment}));
   },
   async retryUnsubmittedEmployeeChat(projectKey,{requestId,confirm,replacementNodeId=null,continueEnrollment=false}){
    if(confirm!==true)throw Error('creation_retry_confirmation_required');
    const initial=await requireCreation(projectKey,requestId);
    if(initial.creationTransport?.kind==='ordinary_chrome'){if(!ordinaryCreation)throw Error('ordinary_creation_provider_unconfigured');return creationSummary(await ordinaryCreation.retryNotSubmitted(projectKey,requestId,{confirm,continueEnrollment,replacementNodeId}));}
    const priorPin=members.enrollmentNode(projectKey,initial.member_id,initial.generation),policy=await adapters.policy(projectKey);
    const first=initial.state==='not_submitted'&&priorPin&&priorPin.accountId!==initial.account_id&&policy.employeeChatAccountId===initial.account_id?
      {client:creationClient}:creationOperations(projectKey,initial);
    const prior=initial.state==='not_submitted'?initial:await first.recover(projectKey,requestId);
    const p=await adapters.policy(projectKey),m=members.get(projectKey,prior.member_id);
    if(p?.authorized!==true||p.allowEmployeeChatCreation!==true||prior.state!=='not_submitted'||m.generation+1!==prior.generation||m.session_key!==null||
      !['unbound','replacement_pending'].includes(m.state)||execution.active(projectKey,m.id))throw Error('creation_retry_not_eligible');
    if(!verifiedCreationNotSubmitted(await first.client.jobByRequest(prior.account_id,requestId),prior))throw Error('creation_retry_not_eligible');
    const pinned=members.enrollmentNode(projectKey,m.id,prior.generation);
    if(replacementNodeId!==null){
     const requested=nodeDirectory?.enrollmentTransport?.(replacementNodeId,prior.project_id,pinned);
     if(!adapters.operatorNodeWorkChat||!requested)throw Error('pinned_enrollment_node_unavailable');
     const kit=nodeEnrollment(projectKey,requested.scope);
     if(!await kit.employeeChatCreator.authorize({project_key:projectKey,account_id:requested.scope.accountId,project_id:prior.project_id}))throw Error('pinned_enrollment_node_unavailable');
     members.pinPendingEnrollment(projectKey,m.id,m.generation,requested.scope);
    }
    ensure();const fresh=await adapters.policy(projectKey),current=members.get(projectKey,m.id);
    if(fresh?.authorized!==true||fresh.allowEmployeeChatCreation!==true||current.generation!==m.generation||current.session_key!==null||current.state!==m.state)
     throw Error('creation_retry_not_eligible');
    chatCreations.archiveUnsubmitted(projectKey,requestId);
    return this.createEmployeeChat(projectKey,{memberId:m.id,expectedGeneration:m.generation,continueEnrollment});
   },
   async listEmployeeChatCreations(projectKey){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return chatCreations.list(projectKey).map(creationSummary);},
   async reconcileEmployeeChatCreation(projectKey,requestId){const row=await requireCreation(projectKey,requestId),ops=creationOperations(projectKey,row);if(!ops.recover)throw Error('creation_provider_unavailable');return creationSummary(await ops.recover(projectKey,requestId));},
   async prepareCreatedEmployeeChat(projectKey,requestId){const row=await requireCreation(projectKey,requestId),ops=creationOperations(projectKey,row);if(!ops.enroll)throw Error('creation_provider_unavailable');return ops.enroll(projectKey,requestId);},
   async listEmployeeChats(projectKey){ensure();return chatEnrollment.list(projectKey);},
   createBoundDevelopmentTools({identity,verifyBinding,...options}={}){ensure();const transport=createTeamTransportBinding({identity,projectKey:identity?.projectKey,verifyBinding:async s=>await verifyBinding(s)===true&&(!sessionBindingVerifier||await sessionBindingVerifier(s)===true)});const verifyPrincipal=createTeamSessionVerifier({members,resolveIdentity:transport.resolveIdentity});const development=createTeamDevelopmentRuntime({...options,onLocalTool:(s,e)=>recordBehavior(s.projectKey,{actorKind:'employee',actorId:s.memberId,action:'tool.invoke',source:'local',...e}),members,dispatches,workspaces,git,authorizeCapability,verifyPrincipal,resolvePrincipal:transport.resolvePrincipal});const whoami=createTeamSelfAwareness({members,profiles:roleProfiles,skills,grants,tasks,projectTypes,resolveIdentity:transport.resolveIdentity});const onboarding=createTeamOnboarding({whoami,organization,resolveProjectBrief:adapters.resolveProjectBrief});const communication=createTeamCommunicationTools({members,profiles:roleProfiles,organization,mailbox,waits,staffing,enrollmentFollowups:(p,id,g)=>enrollmentIncidents.listAssigned(p,id,g),resolveIdentity:transport.resolveIdentity,authorizeProject:async p=>(await adapters.policy(p))?.authorized===true,secretary:secretary?.isEnabled(identity.projectKey)?secretary:null});const leader=createTeamLeaderTools({members,incidents:(p,lead)=>enrollmentIncidents.listOpen(p,{leadOwnerId:lead}),
     acknowledgeEnrollmentIncident:(p,lead,args)=>enrollmentIncidents.acknowledge(p,lead,args),
     delegateEnrollmentIncident:async(p,lead,args,pin)=>{
      const m=members.get(p,args.recipient);
      if(!sessionBindingVerifier||!m?.session_key||!['idle','working','waiting'].includes(m.state)||
         !onboardingReceipts.ready(p,m.id,m.generation,roleProfiles.get(p,m.role)?.revision??0)||
         !await sessionBindingVerifier({projectKey:p,memberId:m.id,sessionKey:m.session_key,generation:m.generation}))throw Error('enrollment_delegate_not_ready');
      const current=members.get(p,m.id);
      if(current.generation!==m.generation||current.session_key!==m.session_key||!['idle','working','waiting'].includes(current.state))throw Error('enrollment_delegate_not_ready');
      const owner=members.get(p,lead);
      if(owner.role!=='lead'||owner.generation!==pin.generation||owner.session_key!==pin.sessionKey||!['idle','working'].includes(owner.state))
       throw Error('leader_access_denied');
      return enrollmentIncidents.delegate(p,lead,args,{projectKey:p,memberId:m.id,generation:m.generation});
     },requests:productRequests,reports:productReports,tasks,inspectCheckpoint,
     preparePhaseBranch:typeof adapters.preparePhaseBranch==='function'?async(identity,args,recheck)=>{
      const p=identity.projectKey;
      const authorize=async()=>{
       ensure();
       const policy=await adapters.policy(p),gate=policy?.hierarchicalPhaseScope;
       if(policy?.authorized!==true||policy.allowHierarchicalPlanExecution!==true||!gate||
          !Array.isArray(gate.phaseIds)||!gate.phaseIds.includes(args.phaseId)||
          gate.requestId!==args.id||gate.requestRevision!==args.requestRevision||gate.version!==args.version||
          !await recheck())return false;
       const plan=planReview.finalized(p,args);
       if(!plan.nodes.some(n=>n.id===args.phaseId&&n.kind==='phase'))return false;
       const selected=tasks.list(p).filter(t=>t.productRequestId===args.id&&t.approvedRevision===args.requestRevision&&
        t.hierarchicalPlan?.version===args.version&&t.hierarchicalPlan.path[0]?.id===args.phaseId);
       const lead=members.get(p,identity.memberId);
       return lead.role==='lead'&&lead.generation===identity.generation&&lead.session_key===identity.sessionKey&&
        ['idle','working'].includes(lead.state)&&selected.length>0&&selected.every(t=>t.executionHold===false);
      };
      if(!await authorize())throw Error('phase_branch_denied');
      return adapters.preparePhaseBranch(p,args,{authorize});
     }:null,continuations,resolveIdentity:transport.resolveIdentity,authorizeProject:async p=>(await adapters.policy(p))?.authorized===true});const bound={catalog:()=>[...development.catalog(),...communication.catalog(),...(screenshotTransfers?employeeScreenshotTools:[]),...(screenshotTransfers&&pilotRuntime?.allowQaScreenshotWithoutIndividualReview===true&&members.get(identity.projectKey,identity.memberId)?.role==='qa'?[qaScreenshotTool]:[]),...(identity.role==='lead'||members.get(identity.projectKey,identity.memberId).role==='lead'?leader.catalog():[]),{name:'openclaw_team_onboarding_ack',description:'Acknowledge onboarding digest.',inputSchema:{type:'object',additionalProperties:false,required:['digest'],properties:{digest:{type:'string'}}}},{name:'openclaw_team_onboarding',description:'Read authenticated employee onboarding context.',inputSchema:{type:'object',additionalProperties:false,properties:{}}},{name:'openclaw_team_whoami',description:'Read your current authenticated employee identity, responsibilities, skills, permissions and task.',inputSchema:{type:'object',additionalProperties:false,properties:{}}}],async call(name,args,context){if(name===qaScreenshotTool.name){if(!screenshotTransfers||pilotRuntime?.allowQaScreenshotWithoutIndividualReview!==true||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==4||!qaScreenshotTool.inputSchema.required.every(k=>Object.hasOwn(args,k)))throw Error('screenshot_qa_policy_denied');const principal=await transport.resolvePrincipal(context),actor=await transport.resolveIdentity(principal);if(!actor||await qaScreenshotAllowed(actor.projectKey)!==true)throw Error('screenshot_qa_policy_denied');return observeEmployee(identity,name,args,async()=>{const a=await reviewConfig.registerQaEvidence(actor,args);return screenshotTransfers.submit(actor,{messageId:a.messageId,artifactId:a.artifactId});});}if(screenshotTransfers&&employeeScreenshotTools.some(t=>t.name===name)){const principal=await transport.resolvePrincipal(context),actor=await transport.resolveIdentity(principal);if(!actor)throw Error('team_principal_unverified');return observeEmployee(identity,name,args,()=>callEmployeeScreenshotTool(name,args,actor,{stores,transfers:screenshotTransfers,authorize:screenshotAuthorized}));}if(leader.catalog().some(t=>t.name===name)){const principal=await transport.resolvePrincipal(context);if(!principal)throw Error('team_principal_unverified');return observeEmployee(identity,name,args,()=>leader.call(name,args,principal));}if(communication.catalog().some(t=>t.name===name)){const principal=await transport.resolvePrincipal(context);if(!principal)throw Error('team_principal_unverified');return observeEmployee(identity,name,args,()=>communication.call(name,args,principal));}if(!['openclaw_team_whoami','openclaw_team_onboarding','openclaw_team_onboarding_ack'].includes(name)){if(!development.catalog().some(t=>t.name===name))return development.call(name,args,context);const principal=await transport.resolvePrincipal(context);if(!principal)throw Error('team_principal_unverified');return observeEmployee(identity,name,args,()=>development.call(name,args,context));}if(!args||typeof args!=='object'||Array.isArray(args)||(name==='openclaw_team_onboarding_ack'?(Object.keys(args).length!==1||typeof args.digest!=='string'||!/^[a-f0-9]{64}$/.test(args.digest)):Object.keys(args).length!==0))throw Error('whoami_arguments_invalid');const principal=await transport.resolvePrincipal(context);if(!principal)throw Error('team_principal_unverified');if(name==='openclaw_team_onboarding'){const packet=await onboarding(principal);onboardingReceipts.issue(packet.employee,packet.digest);recordBehavior(identity.projectKey,{actorKind:'employee',actorId:identity.memberId,action:'onboarding.read',outcome:'completed',source:'mcp',toolName:name});return packet;}if(name==='openclaw_team_onboarding_ack'){const packet=await onboarding(principal);if(packet.digest!==args.digest)throw Error('onboarding_context_changed');const ack=onboardingReceipts.acknowledge(packet.employee,args.digest);recordBehavior(identity.projectKey,{actorKind:'employee',actorId:identity.memberId,action:'onboarding.confirm',outcome:'completed',source:'mcp',toolName:name});return ack;}const info=await whoami(principal);recordBehavior(identity.projectKey,{actorKind:'employee',actorId:identity.memberId,action:'identity.lookup',outcome:'completed',source:'mcp',toolName:name});return {...info,relationships:organization.relationships(info.projectKey,info.memberId)};}};
    return withTeamPlanTools(bound,{plans:planReview,identity,transport,members,authorizeProject:async p=>(await adapters.policy(p))?.authorized===true,observe:observeEmployee});
   },
   createDevelopmentTools(options={}){ensure();return createTeamDevelopmentRuntime({...options,members,dispatches,workspaces,git,authorizeCapability});},
   async secretarySubmit(p,request){return requireSecretary(p).ownerSubmit(p,request);},
   async secretaryList(p){
    const rows=await requireSecretary(p).ownerList(p),settings=await requireSecretary(p).ownerSettings(p),incidents=secretaryIncidents?.list(p);
    if(incidents)incidents.chatDiagnostics=incidents.chatDiagnostics.flatMap(({binding,...row})=>{
     try{const current=chatRegistryScope(p,row.member,row.generation);return current&&chatBindingDigest(current)===binding?[row]:[];}catch{return [];}
    });
    return {rows,settings,incidents};
   },
   async secretarySettings(p){return requireSecretary(p).ownerSettings(p);},
   async updateSecretarySettings(p,input){return requireSecretary(p).ownerUpdateSettings(p,input);},
   async secretaryStatus(p,id){return requireSecretary(p).ownerStatus(p,id);},
   async secretaryReview(p,id,review){return requireSecretary(p).ownerReview(p,id,review);},
   async secretaryAccept(p,id,proof){return requireSecretary(p).ownerAccept(p,id,proof);},
   listProjects(){
    ensure();
    const linkedProjects=new Set(chatRegistry.listProjects().filter(p=>p.provider_project_id).map(p=>p.project_key));
    return projectTypes.listProjects().map(p=>{
     const definition=chatRegistry.userProject(p.projectKey);
     return {...p,...definition,chatProjectLinked:linkedProjects.has(p.projectKey),projectKind:definition?'development':'workspace'};
    });
   },
   async registerProjectType(projectKey,type){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();if(members.list(projectKey).length||tasks.list(projectKey).length)throw Error('project_type_requires_empty_project');return projectTypes.registerProject(projectKey,type);},
   async saveCapabilityGrant(projectKey,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return grants.save(projectKey,input);},
   async setDirectSuperior(projectKey,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return organization.setDirectSuperior(projectKey,input);},
   async addReportingRelationship(projectKey,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return organization.add(projectKey,input);},
   async removeReportingRelationship(projectKey,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return organization.remove(projectKey,input);},
   async listProductSkillDrafts(projectKey){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    return inspectProductSkillDrafts(skills,projectKey);
   },
   async importProductSkillDrafts(projectKey){
    ensure();if(typeof adapters.readProductSkillDraft!=='function'||(await adapters.policy(projectKey))?.authorized!==true)
     throw Error('product_draft_import_denied');
    ensure();
    return stageProductSkillDrafts({registry:skills,projectKey,readDraft:async draft=>{
     const content=await adapters.readProductSkillDraft(projectKey,draft);ensure();
     if((await adapters.policy(projectKey))?.authorized!==true)throw Error('product_draft_import_denied');
     ensure();return content;
    }});
   },
   async prepareGameProductRole(projectKey,{confirm}={}){
    ensure();const policy=await adapters.policy(projectKey);
    if(confirm!==true||policy?.authorized!==true||policy.allowGameProductRecruitment!==true||typeof adapters.readProductSkillDraft!=='function')throw Error('product_role_activation_denied');
    const old=roleProfiles.get(projectKey,'product');
    if(old&&!gameProductRecruitmentReady(skills,projectKey,old))throw Error('product_role_existing_profile_requires_review');
    if(old)return {ready:true,skillCount:productSkillIds.length};
    await stageProductSkillDrafts({registry:skills,projectKey,readDraft:async draft=>{
     const content=await adapters.readProductSkillDraft(projectKey,draft);ensure();
     if((await adapters.policy(projectKey))?.allowGameProductRecruitment!==true)throw Error('product_role_activation_denied');
     return content;
    }});
    ensure();const fresh=await adapters.policy(projectKey);ensure();
    if(fresh?.authorized!==true||fresh.allowGameProductRecruitment!==true||roleProfiles.get(projectKey,'product'))throw Error('product_role_activation_changed');
    approveGameProductSkills(skills,projectKey);
    if(!projectTypes.hasRole(projectKey,'product'))projectTypes.registerRole(projectKey,{role:'product',label:'产品'});
    const profile=roleProfiles.save(projectKey,'product',{expectedRevision:0,responsibilities:'Design approved game rules, narrative and quests, balance, levels and validated content. Deliver reviewed specifications for Lead and independent QA. No management, staffing, publishing or execution authority.',skills:[...productSkillIds],requestedCapabilities:[]});
    return {ready:gameProductRecruitmentReady(skills,projectKey,profile),skillCount:productSkillIds.length};
   },
   async readSkillVersion(projectKey,{id,version}={}){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    const row=skills.readVersion(projectKey,id,version);
    return {...row,source:productSkillSource(row)};
   },
   async registerSkill(projectKey,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return skills.register({...input,projectKey});},
   async approveSkill(projectKey,{id,version}){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();skills.approve(projectKey,id,version);return {id,version,approved:true};},
   async saveRoleSkills(projectKey,{role,expectedRevision,skillIds}){
    ensure();
    if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');
    ensure();return updateRoleSkills({roleProfiles,skills,projectKey,role,expectedRevision,skillIds});
   },
   async saveRoleProfile(projectKey,role,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return roleProfiles.save(projectKey,role,input);},
   async registerRole(projectKey,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return projectTypes.registerRole(projectKey,input);},
   async decideStaffing(projectKey,{id,approve}){ensure();if(approve===true&&!workState.allowsNew(projectKey))throw Error('project_work_not_open');const policy=await adapters.policy(projectKey);if(policy?.authorized!==true)throw Error('project_not_authorized');ensure();const r=staffing.list(projectKey).find(v=>v.id===id);if(!r||!projectTypes.hasRole(projectKey,r.role))throw Error('staffing_role_invalid');const decision=staffing.decide(projectKey,id,{approver:'authorized-operator',approve,maxMembers:policy.maxMembers??12,currentMembers:members.list(projectKey).length});
    if(approve===true&&policy.provisionApprovedStaffing===true){
     try{
      const created=staffingProvision.run(projectKey,{requestId:id});
      for(const m of created)ensureDefaultTeamRoleProfile({profiles:roleProfiles,projectTypes,projectKey,role:m.role});
      return {...decision,provisioned:staffing.slots(projectKey,id).filter(s=>!!s.member_id).length,activation:'local_only'};
     }catch{return {...decision,activation:'pending_reconciliation'};}
    }
    return decision;},
   async provisionApprovedStaffing(projectKey,id){
    ensure();const policy=await adapters.policy(projectKey);
    if(policy?.authorized!==true||policy.provisionApprovedStaffing!==true)throw Error('staffing_provision_not_enabled');
    const request=staffing.list(projectKey).find(r=>r.id===id);
    if(request?.state!=='approved'||!projectTypes.hasRole(projectKey,request.role))throw Error('approved_staffing_required');
    assertRecruitableRole(request.role);
    const created=staffingProvision.run(projectKey,{requestId:id});
    ensureDefaultTeamRoleProfile({profiles:roleProfiles,projectTypes,projectKey,role:request.role});
    return {requestId:id,created,provisioned:staffing.slots(projectKey,id).filter(s=>!!s.member_id).length,activation:'local_only'};
   },
   async bootstrapManagedLeader(projectKey){ensure();const policy=await adapters.policy(projectKey);ensure();if(!chatRegistry.userProject(projectKey)||policy?.authorized!==true||policy.allowManagedProjectStaffing!==true)throw Error('managed_staffing_denied');const current=members.list(projectKey).find(m=>m.role==='lead');if(current)return {memberId:current.id,state:current.session_key?'bound':'unbound',created:false};if(members.list(projectKey).length+staffing.reserved(projectKey)>=(policy.maxMembers??12))throw Error('staffing_capacity_exceeded');ensureDefaultTeamRoleProfile({profiles:roleProfiles,projectTypes,projectKey,role:'lead'});const m=members.create(projectKey,{name:'Leader',role:'lead'});organization.ensureDefaults(projectKey);return {memberId:m.id,state:m.state,created:true};},
   async recruitTalent(projectKey,{template,name,provisionId}){
    ensure();const policy=await adapters.policy(projectKey);if(policy?.authorized!==true)throw Error('project_not_authorized');ensure();
    const {role,label,responsibilities,skills:templateSkills,requestedCapabilities,builtin}=template;
    if(role==='product'){if(policy.allowGameProductRecruitment!==true||!gameProductRecruitmentReady(skills,projectKey,roleProfiles.get(projectKey,role)))throw Error('product_role_consultation_only');}else assertRecruitableRole(role);
    const existing=members.list(projectKey).find(m=>m.id===provisionId);
    if(existing){if(existing.role!==role||existing.name!==name?.trim())throw Error('member_provision_conflict');const {session_key,...member}=existing;return member;}
    if(typeof name!=='string'||!name.trim()||name.length>100)throw Error('invalid_member');
    if(members.list(projectKey).length+staffing.reserved(projectKey)>=(policy.maxMembers??12))throw Error('staffing_capacity_exceeded');
    if(role==='lead'&&members.list(projectKey).some(m=>m.role==='lead'))throw Error('project_lead_exists');
    // Import a missing role/profile only. Existing project-specific profiles are never overwritten.
    if(!projectTypes.hasRole(projectKey,role))projectTypes.registerRole(projectKey,{role,label});
    if(!roleProfiles.get(projectKey,role)){
     const standard=builtin&&ensureDefaultTeamRoleProfile({profiles:roleProfiles,projectTypes,projectKey,role});
     if(!standard)roleProfiles.save(projectKey,role,{expectedRevision:0,responsibilities,skills:templateSkills,requestedCapabilities});
    }
    const {session_key,...member}=members.create(projectKey,{name,role,provisionId});organization.ensureDefaults(projectKey);return member;
   },
   async createMember(projectKey,input){ensure();assertRecruitableRole(input.role);const policy=await adapters.policy(projectKey);if(policy?.authorized!==true)throw new Error('project_not_authorized');ensure();if(members.list(projectKey).length+staffing.reserved(projectKey)>=(policy.maxMembers??12))throw Error('staffing_capacity_exceeded');const {session_key,...member}=members.create(projectKey,{name:input.name,role:input.role});ensureDefaultTeamRoleProfile({profiles:roleProfiles,projectTypes,projectKey,role:member.role});organization.ensureDefaults(projectKey);return member;},
   async bindMember(projectKey,{memberId,sessionKey,expectedGeneration}){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw new Error('project_not_authorized');ensure();
    if(execution.active(projectKey,memberId))throw Error('employee_response_busy');
    if(sessionBindingVerifier?await sessionBindingVerifier({projectKey,memberId,sessionKey,expectedGeneration})!==true:typeof adapters.verifyBinding!=='function'||await adapters.verifyBinding({projectKey,memberId,sessionKey,expectedGeneration},stores)!==true)throw new Error('session_binding_unverified');
    ensure();if(execution.active(projectKey,memberId))throw Error('employee_response_busy');const {session_key,...member}=members.bind(projectKey,memberId,{sessionKey,expectedGeneration});return member;
   },
   async retireMember(projectKey,{memberId,expectedGeneration}){
    ensure();const policy=await adapters.policy(projectKey);
    if(policy?.authorized!==true||policy.allowRetirement!==true)throw Error('employee_retirement_disabled');
    const available=()=>{
     const m=members.get(projectKey,memberId);
     if(m.generation!==expectedGeneration)throw Error('stale_generation');
     if(!['unbound','idle'].includes(m.state)||m.task_id!==null||m.dispatch_id!==null||
      execution.active(projectKey,memberId)||dispatches.unsettled(projectKey).some(d=>d.member_id===memberId)||
      mailbox.inbox(projectKey,memberId,{limit:1}).length)throw Error('retirement_handoff_required');
     return m;
    };
    const m=available();
    const revoked=m.session_key===null||typeof adapters.verifyEmployeeAccessRevoked==='function'&&
     await adapters.verifyEmployeeAccessRevoked({projectKey,memberId,generation:m.generation,sessionKey:m.session_key},stores)===true;
    ensure();available();
    const {session_key,...retired}=members.retire(projectKey,memberId,{expectedGeneration,oldAccessRevoked:revoked});
    return retired;
   },
   async lostEmployeeChatNodeOptions(projectKey,{memberId,expectedGeneration}){
    ensure();const policy=await adapters.policy(projectKey);if(policy?.authorized!==true||policy.allowLostEmployeeChatReplacement!==true||!adapters.operatorNodeWorkChat||typeof nodeDirectory?.enrollmentTransport!=='function')return {configurable:false,nodes:[]};
    const m=members.get(projectKey,memberId);
    if(m.generation!==expectedGeneration||!['idle','replacement_pending','unbound'].includes(m.state))return {configurable:false,nodes:[]};
    const projectId=chatRegistry.listProjects().find(r=>r.project_key===projectKey)?.provider_project_id;
    const obs=m.session_key&&await canUseNodeSelection(projectKey)?await nodeSelection.options(projectKey,{memberId,expectedGeneration}):{selected:{},nodes:(await nodeDirectory.snapshot()).nodes.map(n=>({...n,selectable:n.state==='verified'}))};
    const prior=members.enrollmentNode(projectKey,memberId,m.session_key?expectedGeneration:expectedGeneration+1);
    return {configurable:true,preferredNodeId:obs.selected.nodeId??prior?.nodeId??null,nodes:obs.nodes.map(({id,label,selectable})=>({id,label,selectable:selectable&&(!prior||m.session_key||id===prior.nodeId)&&!!nodeDirectory.enrollmentTransport(id,projectId)}))};
   },
   async prepareLostEmployeeChatReplacement(projectKey,{memberId,expectedGeneration,confirm,useDefaultProvider=false,replacementNodeId=null}){
    ensure();
    if(confirm!==true)throw Error('lost_employee_chat_confirmation_required');
    const allowed=async()=>{const p=await adapters.policy(projectKey);ensure();return p?.authorized===true&&p.allowLostEmployeeChatReplacement===true&&p.allowEmployeeChatCreation===true&&p.allowEmployeeInitialization===true?p:null;};
    const policy=await allowed();
    if(!policy||!creationStart||!employeeInitialization||typeof adapters.verifyMissingEmployeeChat!=='function')throw Error('lost_employee_chat_replacement_unavailable');
    const local=()=>{
     const m=members.get(projectKey,memberId),conversationId=m.session_key;
     if(m.generation!==expectedGeneration||!conversationId||m.state!=='idle'||m.task_id!==null||m.dispatch_id!==null||
       execution.active(projectKey,memberId)||dispatches.unsettled(projectKey).some(d=>d.member_id===memberId)||
       workspaces.list(projectKey).some(w=>w.member_id===memberId&&w.generation===m.generation&&!['released','cancelled'].includes(w.state))||
       logical.hasLiveEmployeeEnvironment(projectKey,memberId,m.generation)||
       grants.list(projectKey).some(g=>g.kind==='session'&&g.subject===memberId+':'+m.generation&&g.capabilities?.length))
      throw Error('employee_chat_replacement_requires_idle');
     const projectId=chatRegistry.listProjects().find(x=>x.project_key===projectKey)?.provider_project_id;
     const r=chatRegistry.get(projectKey,conversationId),v=chatRegistry.verification(projectKey,conversationId),prior=members.enrollmentNode(projectKey,memberId,m.generation);
     if(!projectId||r?.member_id!==memberId||r.generation!==m.generation||v?.generation!==m.generation||v.account_id!==(prior?.accountId??policy.employeeChatAccountId)||prior&&prior.projectId!==projectId)
      throw Error('lost_employee_chat_binding_unverified');
     const pin=(projectKey==='ai-team-lab'||adapters.operatorNodeWorkChat===true)&&nodeSelection?nodeSelection.pin(projectKey,memberId,m.generation):null;
     return {projectKey,accountId:v.account_id,projectId,conversationId,nodeId:pin?.nodeId??null,nodeRevision:pin?.revision??null,prior};
    };
    const scope=local();
    const canChoose=adapters.operatorNodeWorkChat===true&&typeof nodeDirectory?.enrollmentTransport==='function';
    if(canChoose&&!replacementNodeId)throw Error('lost_employee_chat_choose_provider_required');
    if(replacementNodeId&&!canChoose)throw Error('lost_employee_chat_provider_selection_unavailable');
    let enrollment=null;
    if(canChoose){
     const target=nodeDirectory.enrollmentTransport(replacementNodeId,scope.projectId);
     if(!target)throw Error('pinned_enrollment_node_unavailable');
     enrollment=target.scope;
     const kit=nodeEnrollment(projectKey,enrollment);
     if(!await kit.employeeChatCreator.authorize({project_key:projectKey,account_id:enrollment.accountId,project_id:enrollment.projectId}))throw Error('pinned_enrollment_node_unavailable');
     // A verified connection is not proof that the profile can write.
     // Read the existing admission contract before revoking or reserving.
     const targetRuntime=await target.client.runtime();
     if(targetRuntime?.capabilities?.sendAdmission===true){
      const admission=(await target.client.activeJob(enrollment.accountId,scope.conversationId))?.sendAdmission;
      if(admission?.state==='reconciliation_required')throw Error('pinned_enrollment_node_reconciliation_required');
      if(admission?.state==='busy')throw Error('pinned_enrollment_node_busy');
      if(admission?.state!=='eligible')throw Error('pinned_enrollment_node_admission_unverified');
     }
    }else if((scope.prior||scope.nodeId&&nodeDirectory?.accountMatches?.(scope.nodeId,scope.accountId)!==true)&&useDefaultProvider!==true)
     throw Error('lost_employee_chat_default_provider_confirmation_required');
    const proof=async nodeId=>await nodeDirectory?.verifyMissingCandidate?.(nodeId,{projectId:scope.projectId,chatId:scope.conversationId})===true;
    if((scope.prior?!nodeDirectory?.enrollmentTransport?.(scope.prior.nodeId,scope.projectId,scope.prior)||!await proof(scope.prior.nodeId):await adapters.verifyMissingEmployeeChat(scope)!==true)||
     scope.nodeId&&scope.nodeId!==scope.prior?.nodeId&&!await proof(scope.nodeId))
     throw Error('lost_employee_chat_not_confirmed');
    const fresh=await allowed();
    if(!fresh||fresh.employeeChatAccountId!==policy.employeeChatAccountId||JSON.stringify(local())!==JSON.stringify(scope))throw Error('lost_employee_chat_binding_changed');
    const pending=members.prepareIdleReplacement(projectKey,memberId,{expectedGeneration,oldAccessRevoked:true,enrollment});
    return {memberId:pending.id,generation:pending.generation,state:pending.state,chatCreated:false,...(enrollment?{nodeId:enrollment.nodeId}:{})};
   },
   async prepareEmployeeChatReplacement(projectKey,{memberId,expectedGeneration}){
    ensure();const p=await adapters.policy(projectKey);ensure();
    if(p?.authorized!==true||p.allowEmployeeChatReplacement!==true||p.requireOnboarding!==true||
     typeof adapters.verifyEmployeeAccessRevoked!=='function')throw Error('employee_chat_replacement_disabled');
    const check=()=>{
     const m=members.get(projectKey,memberId);
     if(m.generation!==expectedGeneration||m.state!=='idle'||!m.session_key||m.task_id!==null||m.dispatch_id!==null||
      execution.active(projectKey,memberId)||dispatches.unsettled(projectKey).some(x=>x.member_id===memberId))
      throw Error('employee_chat_replacement_requires_idle');
     return m;
    };
    const m=check();
    if(await adapters.verifyEmployeeAccessRevoked({projectKey,memberId,generation:m.generation,sessionKey:m.session_key},stores)!==true)
     throw Error('employee_chat_old_access_unverified');
    ensure();const fresh=await adapters.policy(projectKey);ensure();
    if(fresh?.authorized!==true||fresh.allowEmployeeChatReplacement!==true||fresh.requireOnboarding!==true)
     throw Error('employee_chat_replacement_disabled');
    check();
    const {session_key,...pending}=members.prepareIdleReplacement(projectKey,memberId,{expectedGeneration,oldAccessRevoked:true});
    return pending;
   },
   async advanceEmployeeChatEnrollment(projectKey,requestId){
    ensure();const key=JSON.stringify([projectKey,requestId]);
    let p=advancingEnrollment.get(key);
    if(!p){p=this.runEmployeeChatEnrollment(projectKey,requestId).finally(()=>advancingEnrollment.delete(key));advancingEnrollment.set(key,p);}
    return p;
   },
   async runEmployeeChatEnrollment(projectKey,requestId){
    ensure();const initial=await requireCreation(projectKey,requestId);
    const policy=await adapters.policy(projectKey);ensure();
    if(policy?.authorized!==true||policy.requireOnboarding!==true||policy.allowEmployeeInitialization!==true)throw Error('employee_initialization_disabled');
    const ops=creationOperations(projectKey,initial);
    if(!ops.ordinary&&(!creationRecovery||!creationEnrollment||!employeeInitialization))throw Error('employee_initialization_disabled');
    const row=initial.state==='complete'?initial:await ops.recover(projectKey,requestId);
    if(row.state!=='complete')return {phase:row.state==='not_submitted'?'creation_not_submitted':'creation_pending',requestId,state:row.state,ready:false,...(row.reconciliationReason?{reconciliationReason:row.reconciliationReason,reconciliationCheckedAt:row.reconciliationCheckedAt}:{})};
    const m=members.get(projectKey,row.member_id);
    if(ops.ordinary){
     if(!employeeInitialization)throw Error('employee_initialization_disabled');
     let registered=chatRegistry.get(projectKey,row.conversation_id);
     if(!registered){const candidate=await ops.enroll(projectKey,requestId);if(candidate.chatId!==row.conversation_id||candidate.memberId!==row.member_id||candidate.generation!==row.generation)throw Error('employee_chat_registration_unverified');registered=chatRegistry.get(projectKey,row.conversation_id);}
     if(registered?.member_id!==row.member_id||registered.generation!==row.generation)throw Error('employee_chat_registration_unverified');
     const pin=createdPin({projectKey,memberId:row.member_id,generation:row.generation,accountId:row.account_id,projectId:row.project_id,conversationId:row.conversation_id});
     if(!pin)return {phase:'ordinary_route_pending',requestId,state:'complete',ready:false,registered:true};
     if(!await ordinaryConfig.verifyCreated(pin))return {phase:'ordinary_route_pending',requestId,state:'complete',ready:false,registered:true};
     ensure();if(!await authorizeCreationScope(projectKey,row)||(await adapters.policy(projectKey))?.allowEmployeeInitialization!==true)throw Error('employee_initialization_disabled');
     if(!createdPin({projectKey,memberId:row.member_id,generation:row.generation,accountId:row.account_id,projectId:row.project_id,conversationId:row.conversation_id}))throw Error('ordinary_creation_scope_changed');
     if(!chatRegistry.verification(projectKey,row.conversation_id))chatRegistry.recordVerification(projectKey,row.conversation_id,{accountId:row.account_id,generation:row.generation,verifiedAt:Date.now()});
     return this.initializeEmployeeChat(projectKey,{memberId:row.member_id,chatId:row.conversation_id,expectedGeneration:row.generation-1});
    }
    if(m.session_key!==row.conversation_id||m.generation!==row.generation){
     const candidate=await ops.enroll(projectKey,requestId);
     ensure();
     if(candidate.chatId!==row.conversation_id||candidate.memberId!==row.member_id||candidate.generation!==row.generation)
      throw Error('employee_chat_registration_unverified');
     // prepare independently rechecked current Provider project membership.
     // initialize still requires its own authenticated session proof.
     chatRegistry.recordVerification(projectKey,candidate.chatId,{accountId:row.account_id,generation:row.generation,verifiedAt:Date.now()});
    }
    return this.initializeEmployeeChat(projectKey,{memberId:row.member_id,chatId:row.conversation_id,expectedGeneration:row.generation-1});
   },
   async initializeEmployeeChat(projectKey,{memberId,chatId,expectedGeneration}){
    ensure();const policy=await adapters.policy(projectKey);
    if(policy?.authorized!==true||policy.requireOnboarding!==true||policy.allowEmployeeInitialization!==true||!employeeInitialization)
     throw Error('employee_initialization_disabled');
    if(!Number.isSafeInteger(expectedGeneration)||expectedGeneration<0||expectedGeneration>=Number.MAX_SAFE_INTEGER)
     throw Error('invalid_employee_initialization');
    const intended=expectedGeneration+1,registered=chatRegistry.get(projectKey,chatId);
    const created=ordinaryCreationRow({projectKey,memberId,generation:intended});if(created&&(!createdPin({projectKey,memberId,generation:intended,accountId:created.account_id,projectId:created.project_id,conversationId:chatId})||!chatRegistry.verification(projectKey,chatId)))throw Error('ordinary_creation_route_required');
    const signed=members.signedStage(projectKey,memberId,expectedGeneration-1);
    if(signed){
     if(signed.target_chat!==chatId)throw Error('signed_chat_target_changed');
     const fence=execution.get(projectKey,signed.lease_id);
     if(fence?.state==='reserved'&&fence.kind==='handoff'&&fence.member===memberId&&
      fence.generation===signed.source_generation&&fence.work_key==='chat-switch:'+signed.signoff_id){
      const phased=members.get(projectKey,memberId);
      if(phased.state==='replacement_pending'&&phased.generation===expectedGeneration&&!phased.session_key)
       execution.transition(projectKey,fence.id,{generation:fence.generation,expectedState:'reserved',state:'cancelled',verified:true});
     }
    }
    if(registered?.member_id!==memberId||registered.generation!==intended||!chatRegistry.verification(projectKey,chatId))
     throw Error('employee_chat_registration_unverified');
    let row=members.get(projectKey,memberId);
    const replacing=row.state==='replacement_pending'&&members.hasIdleReplacement(projectKey,memberId,expectedGeneration);
    if((row.state==='unbound'||replacing)&&row.session_key===null&&row.generation===expectedGeneration){
     if(execution.active(projectKey,memberId))throw Error('employee_response_busy');
     if(await sessionBindingVerifier({projectKey,memberId,sessionKey:chatId,expectedGeneration})!==true)
      throw Error('session_binding_unverified');
     ensure();const current=await adapters.policy(projectKey);ensure();
     if(current?.authorized!==true||current.requireOnboarding!==true||current.allowEmployeeInitialization!==true||execution.active(projectKey,memberId))
      throw Error('employee_initialization_disabled');
     if(replacing&&current.allowEmployeeChatReplacement!==true&&current.allowLostEmployeeChatReplacement!==true)throw Error('employee_chat_replacement_disabled');
     row=replacing?members.finishIdleReplacement(projectKey,memberId,{sessionKey:chatId,expectedGeneration}):members.bind(projectKey,memberId,{sessionKey:chatId,expectedGeneration});
    }
    if(row.session_key!==chatId||row.generation!==intended||row.state!=='idle')throw Error('employee_initialization_binding_invalid');
    return employeeInitialization.start(projectKey,{memberId,generation:intended});
   },
   async retryUnsubmittedEmployeeInitialization(projectKey,{memberId,generation,expectedOperationId}){
    ensure();const policy=await adapters.policy(projectKey);ensure();
    if(policy?.authorized!==true||policy.requireOnboarding!==true||policy.allowEmployeeInitialization!==true||!employeeInitialization||!ordinaryAssigned({projectKey,memberId,generation}))throw Error('employee_initialization_recovery_disabled');
    return employeeInitialization.retryUnsubmitted(projectKey,{memberId,generation,expectedOperationId});
   },
   async reconcileEmployeeInitialization(projectKey,{memberId,generation,recoverUnsubmitted=false}){
    ensure();const policy=await adapters.policy(projectKey);ensure();
    if(policy?.authorized!==true||policy.requireOnboarding!==true||policy.allowEmployeeInitialization!==true||!employeeInitialization)
     throw Error('employee_initialization_disabled');
    if(recoverUnsubmitted&&policy.allowKnownUnsubmittedInitializationRecovery!==true)throw Error('employee_initialization_recovery_disabled');
    return recoverUnsubmitted?employeeInitialization.reconcile(projectKey,{memberId,generation,recoverUnsubmitted}):
      enrollmentReadBudget.run(()=>employeeInitialization.reconcile(projectKey,{memberId,generation,recoverUnsubmitted:false}));
   },
   async createTask(projectKey,input){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw new Error('project_not_authorized');ensure();return tasks.create(projectKey,input);},
   async deliverEmployeeMessage(projectKey,messageId,recipient){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();if(!messageDelivery)throw Error('message_delivery_adapter_unavailable');const message=mailbox.inbox(projectKey,recipient,{limit:100}).find(m=>m.id===messageId);if(!message)throw Error('pending_message_not_found');return messageDelivery.deliver(projectKey,message);},
   async reconcileLeaderResponse(projectKey,id,receipt){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();if(!leaderDelivery)throw Error('leader_delivery_adapter_unavailable');return leaderDelivery.reconcile(projectKey,id,receipt);},
   async reconcileMessageResponse(projectKey,id,receipt){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();if(!messageDelivery)throw Error('message_delivery_adapter_unavailable');return messageDelivery.reconcile(projectKey,id,receipt);},
   async reconcileResponse(projectKey,id,receipt){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return taskResponse.reconcile(projectKey,id,receipt);},
   async reconcileAcknowledgment(projectKey,dispatchId,receipt){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw new Error('project_not_authorized');ensure();
    const d=await dispatcher.reconcileAcknowledgment(projectKey,dispatchId,receipt);
    events.publish({projectKey,eventKey:'dispatch:'+d.id+':'+d.state,type:'dispatch.'+d.state,payload:{dispatchId:d.id,taskId:d.task_id,memberId:d.member_id,generation:d.generation}});
    return d;
   },
   async tick(projectKey){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw new Error('project_not_authorized');ensure();return runtime.tick(projectKey);},
   async start(projectKey){ensure();const p=await adapters.policy(projectKey);ensure();if(p?.authorized!==true)throw new Error('project_not_authorized');if(runtime.start(projectKey))active.add(projectKey);},
   async stop(projectKey){ensure();await runtime.stop(projectKey);active.delete(projectKey);},
   async listProjectDocuments(projectKey){ensure();return projectDocuments.list(projectKey);},
   async readProjectDocument(projectKey,args){ensure();return projectDocuments.read(projectKey,args);},
   async listPlanRooms(projectKey){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    const requests=new Map(productRequests.list(projectKey).map(r=>[r.id,r]));
    return validationArchive.plans(projectKey,planReview.list(projectKey)).map(({requestId,requestRevision,version,state})=>({requestId,requestRevision,version,state,
     title:requests.get(requestId)?.body.trim().slice(0,90)??'已确认需求'}));
   },
   async readPlanRoom(projectKey,args){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    const room=planReview.ownerRoomRead(projectKey,args);
    const invitationsEnabled=await planInvitationAllowed(projectKey);ensure();
    const invitations=room.participants.flatMap(m=>{
     const lane=planInvitations?.status(projectKey,{id:room.requestId,requestRevision:room.requestRevision,version:room.version,memberId:m.id},m,room);
     return lane?[{memberId:m.id,...lane}]:[];
    });
    const recovery=members.list(projectKey).flatMap(m=>{
     const lane=execution.active(projectKey,m.id),parts=lane?.work_key.split(':');
     if(lane?.kind!=='instruction'||parts?.[0]!=='plan-review'||parts[1]!==room.requestId||
        +parts[2]!==room.requestRevision||+parts[3]===room.version||!['running','uncertain'].includes(lane.state))return [];
     return [{memberId:m.id,name:m.name,invitationId:lane.id,state:lane.state,version:+parts[3]}];
    });
    return {...room,invitationsEnabled,invitations,recovery,revisionPlanning:invitationsEnabled&&room.state==='discussion'?leadDraft.revisionStatus(projectKey,{...args,expectedVersion:room.version}):null,finalization:invitationsEnabled?leadFinalization.status(projectKey,{...args,version:room.version}):null};
   },
   async sendLeadPlanFinalization(projectKey,args){
    ensure();if(!await planInvitationAllowed(projectKey))throw Error('plan_invitation_disabled');ensure();
    return leadFinalization.send(projectKey,args);
   },
   async reconcileLeadPlanFinalization(projectKey,args){
    ensure();if(!await planInvitationAllowed(projectKey))throw Error('plan_invitation_disabled');ensure();
    return leadFinalization.reconcile(projectKey,args);
   },
   async reviewObservedLeadRevision(projectKey,args){
    ensure();if(!await planInvitationAllowed(projectKey))throw Error('plan_invitation_disabled');ensure();
    return leadFinalization.reviewObservedRevision(projectKey,args);
   },
   async sendLeadPlanDraft(projectKey,args){
    ensure();if(!await planInvitationAllowed(projectKey))throw Error('plan_invitation_disabled');ensure();
    return leadDraft.send(projectKey,args);
   },
   async reviewObservedLeadRevisionDraft(projectKey,args){
    ensure();if(!await planInvitationAllowed(projectKey))throw Error('plan_invitation_disabled');ensure();
    return leadDraft.reviewObservedRevisionDraft(projectKey,args);
   },
   async reconcileLeadPlanDraft(projectKey,args){
    ensure();if(!await planInvitationAllowed(projectKey))throw Error('plan_invitation_disabled');ensure();
    return leadDraft.reconcile(projectKey,args);
   },
   async sendPlanInvitation(projectKey,args){
    ensure();if(!await planInvitationAllowed(projectKey))throw Error('plan_invitation_disabled');ensure();
    return planInvitations.send(projectKey,args);
   },
   async reconcilePlanInvitation(projectKey,args){
    ensure();if(!await planInvitationAllowed(projectKey))throw Error('plan_invitation_disabled');ensure();
    return planInvitations.reconcile(projectKey,args);
   },
   async postPlanRoom(projectKey,args){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    return planReview.ownerRoomPost(projectKey,args);
   },
   async inspectTaskCheckpoint(projectKey,args){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    const checkpoint=await inspectCheckpoint(projectKey,args);
    recordBehavior(projectKey,{actorKind:'operator',actorId:'operator',action:'task.checkpoint',source:'console',
     targetId:checkpoint.taskId,outcome:['checkpoint_changed','workspace_unverified','response_unverified'].includes(checkpoint.state)?'blocked':'completed'});
    return checkpoint;
   },
   async refreshEnrollmentIncidents(projectKey){
    ensure();const policy=await adapters.policy(projectKey);ensure();
    if(policy?.authorized!==true||policy.trackEnrollmentIncidents===false)throw Error('enrollment_incident_sync_disabled');
    return syncEnrollmentIncidents(projectKey);
   },
   async listBehavior(projectKey,filters){
    ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();
    return behavior.list(projectKey,filters);
   },
   recordOperatorBehavior(projectKey,event){ensure();recordBehavior(projectKey,event);},
   isArchivedValidationAction(input){return isArchivedValidationAction(validationArchive,input);},
   async openclawExecutionStatus(projectKey){ensure();if((await adapters.policy(projectKey))?.authorized!==true)throw Error('project_not_authorized');ensure();return observer?.get(projectKey)??{state:'not_linked',jobs:[],recent:[]};},
   async board(projectKey){ensure();const policy=await adapters.policy(projectKey);if(policy?.authorized!==true)throw new Error('project_not_authorized');ensure();organization.ensureDefaults(projectKey);
    const currentPlans=validationArchive.plans(projectKey,planReview.list(projectKey)),currentTasks=visibleTasks(projectKey),currentMembers=members.list(projectKey),currentDispatches=dispatches.unsettled(projectKey);
    const proposedRows=visibleRequests(projectKey),archiveSummary={requests:validationArchive.entries(projectKey),tasks:tasks.list(projectKey).length-currentTasks.length};
    const proposalEnabled=!!ownerLeadProposal&&await ownerLeadAllowed(projectKey)===true;
    const planReviewEnabled=await planInvitationAllowed(projectKey);
    const ownerWorkChatReady=ownerWorkChat&&policy.allowOwnerWorkChat===true?Object.fromEntries(await Promise.all(currentMembers.map(async m=>[
     m.id,await ownerWorkChat.availability(projectKey,m.id,m.generation)]))):{};
    ensure();
    const ownerDmAttachmentReady={};
    if(ownerWorkChat&&adapters.ownerWorkChat?.allowAttachments&&typeof adapters.ownerWorkChat.client?.postOwnerWorkChatAttachments==='function'&&policy.allowOwnerWorkChat===true){
     const provider=await adapters.ownerWorkChat.client.runtime().catch(()=>null);
     for(const m of currentMembers)if(ownerWorkChatReady[m.id]===true&&await ownerWorkChat.attachmentAvailability(projectKey,m.id,m.generation,provider))
      ownerDmAttachmentReady[m.id]={enabled:true,generation:m.generation};
    }
    ensure();
    const creationRows=chatCreations.list(projectKey);
    const creationByMember=new Map(creationRows.map(r=>[r.member_id+':'+r.generation,r]));
    const boundModels=Object.fromEntries(currentMembers.filter(m=>m.session_key&&m.state!=='retired').map(m=>[m.id,boundEmployeeModelEvidence(projectKey,m,creationByMember.get(m.id+':'+m.generation))]));
    return {roleMergeAvailable:!!roleMerge&&policy.allowRoleMerge===true,projectWorkState:await readWorkState(projectKey),boundModels,leadSuccessionAvailable:projectTypes.typeOf(projectKey)==='development'&&successionEnabled(policy),
     successions:succession.list(projectKey),signedChatSwitches:currentMembers.flatMap(m=>{
      const row=m.state==='replacement_pending'?members.signedStage(projectKey,m.id,m.generation-1):
       m.state==='idle'?members.signedStage(projectKey,m.id,m.generation-2):null;
      if(!row||m.state==='idle'&&m.session_key!==row.target_chat)return [];
      const phase=m.state==='replacement_pending'?'awaiting_initialization':onboardingReceipts.ready(projectKey,m.id,m.generation,roleProfiles.get(projectKey,m.role)?.revision??0)?'ready':'initialization_pending';
      if(phase==='ready'&&Date.now()-row.staged_at>86400000)return [];
      return [{memberId:m.id,state:phase,expectedGeneration:row.source_generation+1,targetGeneration:row.source_generation+2,targetChatId:row.target_chat}];
     }),chatRecoveryCards:currentMembers.map(m=>makeChatRecovery(projectKey,m)).filter(Boolean),archiveSummary,openclawExecutionWatchEnabled:!!observer,replacementEnrollmentNodes:Object.fromEntries(currentMembers.filter(m=>m.state==='replacement_pending').flatMap(m=>{const pin=members.enrollmentNode(projectKey,m.id,m.generation+1);return pin?[[m.id,nodeDirectory?.nodeLabel?.(pin.nodeId)??pin.nodeId]]:[];})),employeeOrdinaryProfileSelectionAvailable:!!ordinarySelection&&policy.allowOwnerWorkChat===true,employeeProviderNodeSelectionAvailable:await canUseNodeSelection(projectKey),lostEmployeeChatReplacementEnabled:policy.authorized===true&&policy.allowLostEmployeeChatReplacement===true&&!!creationStart&&!!employeeInitialization,employeePersonaEnabled:process.env.OPENCLAW_EMPLOYEE_PERSONA_V1==='1',ordinaryCreationProfiles:ordinaryConfig?.creationOptions?.(projectKey,chatRegistry.listProjects().find(p=>p.project_key===projectKey)?.provider_project_id)??[],employeeEnrollmentAvailable:(!!creationStart||ordinaryConfig?.linkedCreationEnabled&&ordinaryConfig.hasCreationScope(projectKey))&&!!employeeInitialization&&policy.authorized===true&&policy.allowEmployeeChatCreation===true&&policy.allowEmployeeInitialization===true,managedStaffingEnabled:policy.allowManagedProjectStaffing===true,ownerWorkChatReady,ownerDmAttachmentReady,projectShortCode:chatRegistry.userProject(projectKey)?.shortCode??null,projectGit:await describeManagedGit(projectKey),chatProvision:((r)=>r?{name:r.name,state:r.state,code:r.code}:null)(chatRegistry.userProvision(projectKey)),
     automaticChatProject:!!adapters.projectSetup?.alProjects,ownerLeadProposalEnabled:proposalEnabled,ownerLeadPending:proposalEnabled?proposedRows.filter(r=>['submitted','revision_requested'].includes(r.state)).map(r=>({
     id:r.id,revision:r.revision,...ownerLeadProposal.status(projectKey,r.id,r.revision)
    })):[],autonomousDelivery:projectAutonomousDelivery({pipeline:delivery,projectKey,policy,plans:currentPlans,requests:proposedRows}),planExecution:projectPlanExecution({plans:currentPlans,tasks:currentTasks,members:currentMembers,dispatches:currentDispatches,
     paused:!workState.allowsNew(projectKey)||policy.paused===true,executionEnabled:policy.allowHierarchicalPlanExecution===true}),hierarchicalExecutionEnabled:policy.allowHierarchicalPlanExecution===true,leadPlanDraftEnabled:!!leadDraft&&planReviewEnabled,leadPlanDrafts:leadDraft&&planReviewEnabled?proposedRows.filter(r=>r.state==='approved'&&!r.task_plan).flatMap(r=>{const receipt=leadDraft.status(projectKey,{id:r.id,requestRevision:r.revision});return receipt?[{id:r.id,revision:r.revision,...receipt}]:[];}):[],taskPlanReviews:currentPlans,recentBehavior:behavior.list(projectKey,{limit:5}).rows,enrollmentIncidentTracking:policy.trackEnrollmentIncidents!==false,leaderEnrollmentInbox:enrollmentIncidents.listOpen(projectKey),chatCreations:creationRows.map(creationSummary),developmentPolicy:employeeDevelopmentPolicy(),scheduler:runtime.status(projectKey),readiness:inspectTeamReadiness({adapters,providers,policy,responseEnabled,messageEnabled}),onboarding:currentMembers.map(m=>({memberId:m.id,generation:m.generation,persona:onboardingReceipts.persona(projectKey,m.id,m.generation),ready:onboardingReceipts.ready(projectKey,m.id,m.generation,roleProfiles.get(projectKey,m.role)?.revision??0)})),staffingRequests:staffing.list(projectKey),messageWaits:waits.list(projectKey),recentMessages:mailbox.recent(projectKey),employeeScreenshotReceipts:screenshotTransfers&&policy.allowEmployeeScreenshotTransfer===true?screenshotTransfers.list(projectKey,mailbox.recent(projectKey).map(m=>m.id)):[],productAttention:productAttention({requests:proposedRows,reports:visibleReports(projectKey),tasks:currentTasks}),productReports:visibleReports(projectKey),productRequests:proposalEnabled?proposedRows.map(r=>({...r,dialogue:productRequests.dialogue(projectKey,r.id)})):proposedRows,productProgress:proposedRows.map(r=>productProgress(r,currentTasks)),leaderDeliveryEnabled:leaderEnabled&&policy.allowLeaderDelivery===true,leaderQueue:inspectLeaderQueue({requests:visibleLeaderRequests,members,execution,projectKey}),responseProtectionEnabled:responseEnabled,messageDeliveryEnabled:messageEnabled,responseLanes:currentMembers.map(m=>execution.active(projectKey,m.id)).filter(Boolean),organization:organization.list(projectKey),capabilityGrants:grants.list(projectKey),skills:skills.list(projectKey),gameProductRecruitment:{available:policy.allowGameProductRecruitment===true&&typeof adapters.readProductSkillDraft==='function',ready:policy.allowGameProductRecruitment===true&&gameProductRecruitmentReady(skills,projectKey,roleProfiles.get(projectKey,'product'))===true},staffingCapacity:{max:policy.maxMembers??12,reserved:staffing.reserved(projectKey)},projectType:projectTypes.typeOf(projectKey),roles:projectTypes.listRoles(projectKey),roleProfiles:roleProfiles.list(projectKey),tasks:currentTasks,members:currentMembers,dispatches:currentDispatches,workspaces:workspaces.list(projectKey),recoveryRequired:currentDispatches.filter(d=>['reserved','sending','uncertain'].includes(d.state)).map(d=>({dispatchId:d.id,taskId:d.task_id,memberId:d.member_id,state:d.state,updatedAt:d.updated_at}))};},
   async close(){if(closed)return;closed=true;clearInterval(workStateTimer);clearInterval(secretaryIncidentTimer);await secretaryIncidentWatch?.close();clearInterval(enrollmentTimer);clearInterval(successionTimer);await succession.drain();await enrollmentContinuation.drain();await observer?.close();clearInterval(deliveryTimer);clearInterval(screenshotTimer);await screenshotTransfers?.drain();await delivery?.drain();await deliveryAdapter?.close?.();await Promise.allSettled([...active].map(p=>runtime.stop(p)));await runtime.drain();for(const s of opened.reverse())s.close();}
  };
  for(const action of newProjectWorkActions){if(typeof service[action]!=='function'||['createEmployeeChat','initializeEmployeeChat'].includes(action))continue;const original=service[action].bind(service);service[action]=function(p,...args){service.assertProjectActionAllowed(p,action);return original(p,...args);};}
  const enrollmentContinuation=createEnrollmentContinuation({store:chatCreations,advance:async request=>{
   ensure();
   const p=request.project_key, m=members.get(p,request.member_id);
   if(!m||m.state==='retired'||m.generation>request.generation||
      m.generation===request.generation&&m.session_key!==request.conversation_id||
      m.generation<request.generation-1)return 'done';
   const policy=await adapters.policy(p);
   if(policy?.authorized!==true||policy.requireOnboarding!==true||policy.allowEmployeeInitialization!==true)return;
   if(request.state==='reserved'){
    // This journal state is before the original Provider call. The existing
    // row can be used again, but a submitting/unknown row is never re-posted.
    await service.createEmployeeChat(p,{memberId:request.member_id,expectedGeneration:request.generation-1,continueEnrollment:true});
    return;
   }
   const inspected=await service.reconcileEmployeeChatCreation(p,request.request_id);
   if(inspected.state==='not_submitted')return 'done';
   if(inspected.state!=='complete'||inspected.verifiedInstant!==true)return;
   const live=members.get(p,request.member_id);
   if(live.generation===request.generation){
    if(live.session_key!==chatCreations.get(p,request.request_id).conversation_id)return 'done';
    if(onboardingReceipts.ready(p,live.id,live.generation,roleProfiles.get(p,live.role)?.revision??0))return 'done';
    const lane=execution.active(p,live.id),receipt=onboardingReceipts.get(p,live.id,live.generation);
    const exactOnboarding=lane?.kind==='instruction'&&lane.generation===live.generation&&lane.work_key.startsWith('onboard:');
    if((lane||receipt)&&!(exactOnboarding&&lane.state==='reserved')){
     if(exactOnboarding&&['running','uncertain'].includes(lane.state)&&!advancingEnrollment.has(JSON.stringify([p,request.request_id]))){
      const result=await service.reconcileEmployeeInitialization(p,{memberId:live.id,generation:live.generation,recoverUnsubmitted:false});
      if(result.ready)return 'done';
     }
     return;
    }
   }
   const result=await service.advanceEmployeeChatEnrollment(p,request.request_id);
   if(result.ready)return 'done';
  }});
  const enrollmentTimer=creationRecovery&&employeeInitialization?setInterval(()=>{if(!closed)void enrollmentContinuation.poll().catch(()=>{});},5000):null;
  enrollmentTimer?.unref?.();
  let pollingSuccession=false;
  const successionTimer=ownerWorkChat&&employeeInitialization&&creationStart?setInterval(async()=>{
   if(closed||pollingSuccession)return;
   pollingSuccession=true;
   try{await succession.poll();}catch(e){adapters.onError?.(e);}finally{pollingSuccession=false;}
  },5000):null;
  successionTimer?.unref?.();
  const secretaryIncidentTimer=secretaryIncidentWatch?setInterval(()=>{void secretaryIncidentWatch.poll();},30000):null;
  secretaryIncidentTimer?.unref?.();
  return service;
 }catch(e){for(const s of opened.reverse())s.close();throw e;}
}

