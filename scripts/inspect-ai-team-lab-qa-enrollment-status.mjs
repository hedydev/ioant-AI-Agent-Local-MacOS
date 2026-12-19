import {join} from 'node:path';
import {homedir} from 'node:os';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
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
 const principal=Object.freeze({});
 const call=createTeamOperator({service,authorize:async(i,req)=>i===principal&&req.projectKey===labKey&&req.action==='board'});
 const board=await call(principal,{projectKey:labKey,action:'board'});
 const row=board.members.find(m=>m.id===qa);
 const status=row?.enrollmentStatus;
 if(row?.role!=='qa'||status?.state!=='waiting_for_chat'||status.leadOwnerId!=='lab-lead'||board.hierarchicalExecutionEnabled!==false)
  throw Error('LAB_QA_ENROLLMENT_PROJECTION_UNEXPECTED');
 console.log(JSON.stringify({project:'AI-Team-Lab',state:status.state,reason:status.reason,lastVerified:status.lastVerified,
  leadOwnerId:status.leadOwnerId,nextActor:status.nextActor,nextAction:status.nextAction,operationId:status.operationId,
  messagesSent:0,dispatchEnabled:false},null,2));
}finally{await service.close();}
