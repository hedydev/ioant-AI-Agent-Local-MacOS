import {join} from 'node:path';
import {homedir} from 'node:os';
import {realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {readMacLabIdentity,readLocalLabReadiness,labKey} from './ai-team-lab-mac-preflight.mjs';
import {openTeamService} from '../console/team-service.mjs';
import {openTeamWorkforceRequests} from '../console/team-workforce-requests.mjs';

const approved='bb4a9977-e2ff-41fd-a7d3-47f37070e549';
const provisionId='hire-'+approved+'-0';
const requestKey='qa-snake-early-case-review-v1';
export function verifyApprovedQaSlot(staffing){
 const q=staffing.list(labKey).find(x=>x.id===approved);
 if(q?.role!=='qa'||q.count!==1||q.state!=='approved'||q.requester!=='lab-owner'||
    q.request_key!==requestKey||q.approved_by!=='product-owner-delegated')throw Error('LAB_APPROVED_QA_SLOT_UNVERIFIED');
 const slots=staffing.slots(labKey,approved);
 if(slots.length!==1||slots[0].slot!==0||slots[0].member_id!==null&&slots[0].member_id!==provisionId)
   throw Error('LAB_APPROVED_QA_SLOT_UNVERIFIED');
 return slots[0];
}

export async function provisionApprovedLabQa(){
 const identity=readMacLabIdentity(join(homedir(),'Documents','workspace','openclaw-ai-team-lab'),undefined,{approvedUnboundQaId:provisionId});
 const ready=readLocalLabReadiness(identity);
 if(ready.registryVerified.length!==3||ready.onboardingCurrent.length!==3)throw Error('LAB_CORE_TEAM_UNVERIFIED');
 const staffing=openTeamWorkforceRequests(join(identity.data,'staffing.sqlite'));
 const deny=async()=>{throw Error('LAB_QA_PROVISION_ONLY');};
 let service;
 try{
  verifyApprovedQaSlot(staffing);
  service=openTeamService({dataRoot:identity.data,workspaceRoot:join(identity.data,'onboarding-inert-workspace'),providers:new Map(),adapters:{
   policy:async p=>({authorized:p===labKey,paused:true,provisionApprovedStaffing:true,maxMembers:4,allowHierarchicalPlanExecution:false}),
   resolveSession:async()=>null,resolveRepository:deny,resolveBase:deny,acquireLeases:deny,verifyLeases:deny,buildContext:deny,
   health:async()=>[],verifyTaskEvidence:deny,withSettlementLock:deny,verifyAcceptance:deny,revokeTaskAccess:deny
  }});
  const before=service.stores.members.list(labKey);
  if(before.some(m=>m.role==='qa'&&m.id!==provisionId)||before.some(m=>m.role==='lead'&&m.id!=='lab-lead'))
   throw Error('LAB_QA_PROVISION_CONFLICT');
  const applied=await service.provisionApprovedStaffing(labKey,approved);
  const row=service.stores.members.get(labKey,provisionId);
  const profile=service.stores.roleProfiles.get(labKey,'qa');
  const graph=service.stores.organization.relationships(labKey,provisionId);
  if(applied.provisioned!==1||verifyApprovedQaSlot(staffing).member_id!==row.id||row.role!=='qa'||row.state!=='unbound'||
     row.session_key!==null||row.task_id!==null||!profile||!graph.superiors.some(e=>e.superior==='lab-lead'&&e.kind==='reporting'))
   throw Error('LAB_QA_PROVISION_UNVERIFIED');
  return {project:'AI-Team-Lab',role:'qa',provisioned:1,memberId:row.id,reportsTo:'lab-lead',state:'unbound',
   profileRevision:profile.revision,qaChatCreated:false,messagesSent:0,tasksCreated:0,grantsChanged:false,dispatchEnabled:false};
 }finally{staffing.close();await service?.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
 try{if(process.argv.length!==2)throw Error('LAB_QA_PROVISION_ARGS_UNEXPECTED');console.log(JSON.stringify(await provisionApprovedLabQa(),null,2));}
 catch(e){console.error(/^[A-Z_]{1,80}$/.test(e.message)?e.message:'LAB_QA_PROVISION_BLOCKED');process.exitCode=1;}
}
