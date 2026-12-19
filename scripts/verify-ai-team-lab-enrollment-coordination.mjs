import {join} from 'node:path';
import {homedir} from 'node:os';
import {openTeamService} from '../console/team-service.mjs';
import {readMacLabIdentity,labKey} from './ai-team-lab-mac-preflight.mjs';

const qa='hire-bb4a9977-e2ff-41fd-a7d3-47f37070e549-0';
const deny=async()=>{throw Error('LAB_ENROLLMENT_PROJECTION_ONLY');};
const identity=readMacLabIdentity(join(homedir(),'Documents','workspace','openclaw-ai-team-lab'),undefined,{approvedUnboundQaId:qa});
const service=openTeamService({dataRoot:identity.data,workspaceRoot:join(identity.data,'onboarding-inert-workspace'),providers:new Map(),adapters:{
 policy:async p=>({authorized:p===labKey,paused:true,allowHierarchicalPlanExecution:false}),
 resolveSession:async()=>null,resolveRepository:deny,resolveBase:deny,acquireLeases:deny,verifyLeases:deny,
 buildContext:deny,health:async()=>[],verifyTaskEvidence:deny,withSettlementLock:deny,verifyAcceptance:deny,revokeTaskAccess:deny
}});
try{

 const first=await service.refreshEnrollmentIncidents(labKey),second=await service.refreshEnrollmentIncidents(labKey);
 const a=first.leaderInbox.filter(i=>i.memberId===qa),b=second.leaderInbox.filter(i=>i.memberId===qa);
 if(a.length!==1||b.length!==1||a[0].incidentId!==b[0].incidentId||a[0].revision!==b[0].revision||
  b[0].leadOwnerId!=='lab-lead'||b[0].status.state!=='waiting_for_chat'||b[0].coordination!==null||second.changed!==0)
  throw Error('LAB_QA_INBOX_UNVERIFIED');
 console.log(JSON.stringify({project:'AI-Team-Lab',leadOwnerId:'lab-lead',incidentId:b[0].incidentId,memberRole:'qa',
  state:b[0].status.state,revision:b[0].revision,recordsForQa:b.length,repeatedSyncChanges:second.changed,
  leadAcknowledged:false,delegated:false,coordinationAvailable:true,
  messagesSent:0,externalNotificationSent:false,dispatchEnabled:false},null,2));
}finally{await service.close();}
