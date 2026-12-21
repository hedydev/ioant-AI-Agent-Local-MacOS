import test from 'node:test';
import assert from 'node:assert/strict';
import {createManagedTeamRoutes} from '../console/team-managed-staffing-routes.mjs';
import {projectHiringView} from '../console/web/team-project-setup-ui.js';
const accountId='11111111-1111-4111-8111-111111111111',x='g-p-'+'a'.repeat(32),y='g-p-'+'b'.repeat(32),existing='g-p-'+'c'.repeat(32);
function fixture(){
 const managed=new Map([['one',{projectKey:'one',providerProjectId:x}],['two',{projectKey:'two',providerProjectId:y}]]);
 let active=true,verified=true;
 const calls=[];
 const r=createManagedTeamRoutes({managedProjects:managed,enabled:()=>active,accountId,staticScopes:[{projectKey:'original',accountId,projectId:existing}],
  async verifyProject(id){return verified?{id}:null;},
  makeEnrollment:s=>({employeeChatCreator:{authorize:async()=>true,createConversation:async q=>calls.push(['create',s.projectKey,q.projectId])},
   resolveSessionEvidence:async()=>s,
   employeeOnboardingTransport:{send:async()=>s,inspect:async()=>s}}),
  makeOwnerClient:s=>({postOwnerWorkChat:async()=>{calls.push(['owner',s.projectKey,s.projectId]);return s;}})});
 return {managed,r,calls,allow:v=>{active=v;},verify:v=>{verified=v;}};
}
test('managed staffing entry is shown only with server permission; workspace stays unchanged',()=>{
 const p={projectKind:'development',parentProjectKey:'workspace'};
 assert.equal(projectHiringView(p).available,false);
 assert.equal(projectHiringView(p,{managedStaffingEnabled:false}).available,false);
 assert.equal(projectHiringView(p,{managedStaffingEnabled:true}).managed,true);
 assert.equal(projectHiringView({projectKind:'workspace'}).available,true);
});
test('onboarding and owner chat use only the exact project and account',async()=>{
 const f=fixture(),e=f.r.enrollment(null),c=f.r.attachOwnerClient({});
 assert.equal(await e.employeeChatCreator.authorize({project_key:'one',account_id:accountId,project_id:y}),false);
 assert.equal(await e.employeeChatCreator.authorize({project_key:'one',account_id:accountId,project_id:x}),true);
 await e.employeeChatCreator.createConversation({accountId,projectId:x});
 await c.postOwnerWorkChat({accountId,projectId:y});
 await assert.rejects(c.postOwnerWorkChat({accountId:'other',projectId:x}),/not_verified/);
 assert.deepEqual(f.calls,[['create','one',x],['owner','two',y]]);
});
test('without live verification or project permission there is no enrollment or send',async()=>{
 const f=fixture(),e=f.r.enrollment(null),c=f.r.attachOwnerClient({});
 f.verify(false);
 await assert.rejects(e.employeeChatCreator.createConversation({accountId,projectId:x}),/not_verified/);
 assert.equal(await e.resolveSessionEvidence({projectKey:'one'}),null);
 f.verify(true);f.allow(false);
 await assert.rejects(c.postOwnerWorkChat({accountId,projectId:y}),/not_verified/);
 assert.deepEqual(f.calls,[]);
});
test('an empty independent project can create an idempotent Leader without binding or sending',async t=>{
 const {mkdtempSync,rmSync}=await import('node:fs'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const {openTeamService}=await import('../console/team-service.mjs');
 const {createTeamProjectSetup}=await import('../console/team-project-setup.mjs');
 const {createTeamOperator}=await import('../console/team-operator.mjs');
 const root=mkdtempSync(join(tmpdir(),'team-initial-leader-')),managed=new Map();
 const no=async()=>{throw Error('unexpected_external_action');};
 let flag=false;
 const svc=openTeamService({dataRoot:join(root,'state'),workspaceRoot:join(root,'work'),providers:new Map(),adapters:{
  projectSetup:{...createTeamProjectSetup({root}),register:r=>managed.set(r.projectKey,r)},
  policy:async p=>({authorized:managed.has(p),allowManagedProjectStaffing:flag,paused:true}),
  resolveSession:no,resolveRepository:no,resolveBase:no,acquireLeases:no,verifyLeases:no,buildContext:no,health:async()=>[],
  verifyTaskEvidence:no,withSettlementLock:no,verifyAcceptance:no,revokeTaskAccess:no
 }});
 t.after(async()=>{await svc.close();rmSync(root,{recursive:true,force:true});});
 await svc.createStandaloneProject({projectKey:'independent-lab',label:'Independent Lab',checkoutMode:'create',chatMode:'none'});
 const op=createTeamOperator({service:svc,authorize:async(p,x)=>p==='owner'&&managed.has(x.projectKey)});
 const input={projectKey:'independent-lab',action:'bootstrapManagedLeader'};
 await assert.rejects(op('owner',input),/managed_staffing_denied/);
 flag=true;await assert.rejects(op('visitor',input),/operator_access_denied/);
 const first=await op('owner',input),repeat=await op('owner',input);
 assert.equal(first.created,true);assert.equal(first.state,'unbound');
 assert.equal(repeat.created,false);assert.equal(first.memberId,repeat.memberId);
 const b=await svc.board(input.projectKey);
 assert.deepEqual(b.members.map(m=>m.role),['lead']);assert.equal(b.managedStaffingEnabled,true);
 assert.deepEqual(b.employeeChatCreations??[],[]);
});
