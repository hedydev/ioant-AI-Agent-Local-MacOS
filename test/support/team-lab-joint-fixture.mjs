import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamService} from '../../console/team-service.mjs';
import {openTeamProductRequests} from '../../console/team-product-requests.mjs';
import {createTeamOperator} from '../../console/team-operator.mjs';

export const project='joint-lab-fixture';
export const git=(cwd,...args)=>execFileSync('/usr/bin/git',['-c','user.name=Lab Fixture','-c','user.email=lab@example.invalid',
 '-c','core.hooksPath=/dev/null',...args],{cwd,encoding:'utf8'}).trim();

export async function jointLab(t){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'team-joint-lab-')));
 const repo=join(root,'repository'),dataRoot=join(root,'team-data');
 mkdirSync(repo);git(repo,'init','-q');writeFileSync(join(repo,'README.md'),'# Local joint Lab fixture\n');
 git(repo,'add','README.md');git(repo,'commit','-qm','fixture base');const base=git(repo,'rev-parse','HEAD');
 const jobs=new Map(),sent=[],messages=[],accepted=new Map(),eventProofs=new Map(),receipts=new Set();
 const policy={authorized:true,paused:false,allowHierarchicalPlanExecution:true,allowTaskContinuations:true,allowLeadRoundWake:true,
  allowPlanInvitations:true,maxParallel:2};
 const projectAllowed=p=>p===project;
 const provider={
  capabilities:async()=>({authorized:true,supported:true,unattendedDispatch:true}),
  send:async({session,scope,deliveryKey})=>{
   assert.equal(scope.projectKey,project);
   const receipt={deliveryKey,sessionId:session.sessionId,generation:scope.generation};
   receipts.add(receipt);sent.push(scope);return receipt;
  },
  verifyReceipt:async({receipt})=>receipts.has(receipt)
 };
 const transport={
  ready:async s=>s.projectKey===project,
  send:async s=>{assert.equal(s.projectKey,project);assert.equal(jobs.has(s.operationId),false);jobs.set(s.operationId,{scope:s});},
  inspect:async s=>{
   const job=jobs.get(s.operationId);
   if(!job?.reply||['operationId','projectKey','memberId','generation','sessionKey'].some(k=>job.scope[k]!==s[k]))return null;
   return {...s,verified:true,reply:JSON.stringify(job.reply)};
  }
 };
 const service=openTeamService({dataRoot,workspaceRoot:join(root,'workspaces'),providers:new Map([['fixture',provider]]),
  adapters:{policy:async p=>p===project?policy:{authorized:false},resolveRepository:async p=>projectAllowed(p)?repo:null,
   resolveBase:async()=>base,planReviewTransport:transport,
   resolveSession:async(s,stores)=>({verified:true,projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,
    provider:'fixture',sessionId:stores.members.get(s.projectKey,s.memberId).session_key}),
   health:async(p,stores)=>stores.members.list(p).map(m=>({projectKey:p,memberId:m.id,generation:m.generation,state:m.state,freezeDispatch:false})),
   acquireLeases:async(s,stores,w)=>({workspaceId:w.workspaceId}),verifyLeases:async(s,g,stores,w)=>g.workspaceId===w.workspaceId,
   buildContext:async()=>({digest:'a'.repeat(64)}),
   verifyResponseCompletion:async(lane,receipt)=>lane.project===project&&receipts.has(receipt),
   resolveMessageRecipient:async(p,id,stores)=>{const m=stores.members.get(p,id);return {verified:true,projectKey:p,id,generation:m.generation,sessionKey:m.session_key,responseIdle:true};},
   sendEmployeeMessage:async s=>{const receipt={fixture:s.deliveryKey};receipts.add(receipt);messages.push(s.message);return receipt;},
   verifyMessageDelivery:async(lane,receipt)=>receipts.has(receipt)&&lane.id===receipt.fixture,
   verifyTaskEvidence:async event=>{const p=eventProofs.get(event.payload.evidenceId);return !!p&&event.projectKey===project&&
     event.type===p.type&&['dispatchId','memberId','taskId','generation','taskRevision'].every(k=>p[k]===event.payload[k]);},
   withSettlementLock:async(p,id,fn)=>fn(),verifyAcceptance:async s=>accepted.get(s.evidenceId)?.dispatchId===s.dispatchId,
   revokeTaskAccess:async s=>accepted.get(s.evidenceId)?.dispatchId===s.dispatchId}});
 const requests=openTeamProductRequests(join(dataRoot,'product-requests.sqlite'));
 t.after(async()=>{requests.close();await service.close();rmSync(root,{force:true,recursive:true});});
 await service.registerProjectType(project,'development');
 await service.tick(project);
 const {members,onboardingReceipts,roleProfiles,events,tasks,reviews}=service.stores;
 for(const [id,role] of [['lead','lead'],['a','developer'],['b','developer'],['qa','qa']]){
  members.create(project,{name:id,role,provisionId:id});
  members.bind(project,id,{sessionKey:id+'-session',expectedGeneration:0});
 }
 await service.tick(project);
 for(const m of members.list(project)){
  const id=m.id,profileRevision=roleProfiles.get(project,m.role)?.revision??0;
  const identity={projectKey:project,memberId:id,generation:m.generation,profileRevision};
  onboardingReceipts.issue(identity,'a'.repeat(64));onboardingReceipts.acknowledge(identity,'a'.repeat(64));
 }
 const owner={kind:'local-console'};
 const dispatch=createTeamOperator({service,authorize:async(i,r)=>i===owner&&r.projectKey===project});
 const call=(action,args={})=>dispatch(owner,{projectKey:project,action,...args});
 const tool=(memberId,name,args)=>{
  const identity={projectKey:project,memberId,sessionKey:memberId+'-session',generation:1};
  const native=service.createBoundDevelopmentTools({identity,verifyBinding:async()=>true,authorizePath:async()=>false});
  return native.call('openclaw_team_'+name,args,{route:{shared:false},binding:{projectKey:project}});
 };
 const reply=(id,value)=>{const row=jobs.get(id);assert.ok(row);row.reply=Object.hasOwn(value,'invitationId')?value:{operationId:id,...value};};
 const event=(type,task,scope,evidenceId)=>{
  const proof={type,taskId:task.id,dispatchId:scope.dispatchId,memberId:scope.memberId,generation:scope.generation,taskRevision:task.revision,evidenceId};
  eventProofs.set(evidenceId,proof);
  events.publish({projectKey:project,eventKey:evidenceId,type,payload:proof});
 };
 function sandboxCommit(path,name,contents,expression){
  writeFileSync(join(path,name),contents);
  git(path,'add',name);git(path,'commit','-qm','fixture '+name);
  assert.equal(git(path,'status','--porcelain'),'');
  execFileSync(process.execPath,['--input-type=module','-e',expression],{cwd:path,stdio:'pipe'});
  assert.equal(git(path,'status','--porcelain'),'');
  return git(path,'rev-parse','HEAD');
 }
 function finish(task,scope,commit){
  const review=reviews.create({projectKey:project,taskId:task.id,authorId:scope.memberId,commit,baseCommit:base});
  reviews.recordTests(project,review.id,{commit,baseCommit:base,outcome:'passed',receiptId:'test-'+review.id,verified:true});
  reviews.recordReview(project,review.id,{reviewerId:'qa',commit,baseCommit:base,decision:'approved',receiptId:'review-'+review.id,verified:true});
  return {
   review:()=>event('task.review_ready',tasks.get(project,task.id),scope,'review-event-'+review.id),
   accept:()=>{const id='accept-'+review.id;accepted.set(id,scope);event('task.accepted',tasks.get(project,task.id),scope,id);}
  };
 }
 return {service,requests,call,tool,reply,jobs,sent,messages,event,sandboxCommit,finish,policy,base,repo};
}
