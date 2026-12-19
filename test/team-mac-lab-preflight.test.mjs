import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareLocalLabRoles} from '../scripts/ai-team-lab-prepare-roles.mjs';
import {DatabaseSync} from 'node:sqlite';
import {summarizeMacLabError,confirmMacLabLive,readMacLabIdentity,readLocalLabReadiness} from '../scripts/ai-team-lab-mac-preflight.mjs';
import {DEVELOPMENT_POLICY_REVISION} from '../console/team-development-policy.mjs';

const projectId='g-p-'+'1'.repeat(32),accountId='11111111-1111-1111-1111-111111111111';
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'mac-preflight-')),lab=join(root,'lab'),data=join(lab,'team-data');
 const qa=join(root,'chatdock-live03-i1DwgQ');mkdirSync(data,{recursive:true});mkdirSync(qa);
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const employees=[['A','lab-developer-a','developer'],['B','lab-developer-b','developer'],['C','lab-lead','lead']].map(([actor,memberId,role],i)=>({
  actor,memberId,role,chatId:'22222222-2222-2222-2222-22222222222'+i,bound:true,generation:1}));
 const write=(dir,n,data)=>writeFileSync(join(dir,n),JSON.stringify(data));
 write(lab,'projects.json',{projects:[{projectKey:'ai-team-lab',label:'AI-Team-Lab'}]});
 write(lab,'enrollment-result.json',{passed:true,count:3,project:'AI-Team-Lab',projectId,automaticDispatchEnabled:false,nativeMcpEnabled:false,employees});
 write(data,'lab-enrollment.json',{projectId,accountId,slots:Object.fromEntries(employees.map(e=>[e.actor,{conversationId:e.chatId}]))});
 write(qa,'qa-ready.json',{port:38479,profileId:accountId});write(qa,'state.json',{providerToken:'fixture-token-not-for-logging'});
 const members=new DatabaseSync(join(data,'members.sqlite'));
 members.exec('CREATE TABLE team_members(project_key,id,role,generation,session_key,state)');
 for(const e of employees)members.prepare('INSERT INTO team_members VALUES(?,?,?,?,?,?)').run('ai-team-lab',e.memberId,e.role,1,e.chatId,'idle');
 members.close();
 return {lab,qa,data,employees};
}
test('read-only preflight distinguishes valid existing binding, missing registry and outdated onboarding',t=>{
 const f=fixture(t),s=readMacLabIdentity(f.lab,f.qa);
 assert.equal(s.employees.length,3);assert.equal(s.runtime.port,38479);
 assert.deepEqual(readLocalLabReadiness(s).registryVerified,[]);
 assert.deepEqual(readLocalLabReadiness(s).onboardingIssues.map(x=>x.reason),Array(3).fill('role_profile_missing'));
 const roles=new DatabaseSync(join(f.data,'role-profiles.sqlite'));
 roles.exec("CREATE TABLE team_role_profiles(project_key,role,revision); INSERT INTO team_role_profiles VALUES('ai-team-lab','developer',2)");
 roles.close();
 const onboarding=new DatabaseSync(join(f.data,'onboarding-receipts.sqlite'));
 onboarding.exec('CREATE TABLE onboarding_receipts(project,member,generation,profile_revision,ack_at,policy_revision)');
 onboarding.prepare('INSERT INTO onboarding_receipts VALUES(?,?,?,?,?,?)').run('ai-team-lab','lab-developer-a',1,2,10,DEVELOPMENT_POLICY_REVISION);
 onboarding.prepare('INSERT INTO onboarding_receipts VALUES(?,?,?,?,?,?)').run('ai-team-lab','lab-developer-b',1,1,10,DEVELOPMENT_POLICY_REVISION);
 onboarding.close();
 assert.deepEqual(readLocalLabReadiness(s).onboardingCurrent,['A']);
 assert.deepEqual(readLocalLabReadiness(s).onboardingIssues,[{actor:'B',reason:'role_profile_changed'},{actor:'C',reason:'role_profile_missing'}]);
 const members=new DatabaseSync(join(f.data,'members.sqlite'));
 members.exec("UPDATE team_members SET generation=2 WHERE id='lab-lead'");members.close();
 assert.throws(()=>readMacLabIdentity(f.lab,f.qa),/LAB_BINDING_UNVERIFIED/);
});
test('live read-only probe checks one profile, exact project, membership and idle status',async t=>{
 const f=fixture(t),s=readMacLabIdentity(f.lab,f.qa);
 let active='idle',extra=false,absent=false,projectReads=0;
 const client={
  runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{
   persistentRequestIds:true,verifiedCompletion:true,jobReconciliation:true,modelModeSelection:true,modelModes:['instant']}}),
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'},...(extra?[{id:'other'}]:[])]}),
  projects:async()=>{projectReads++;return {projects:[{id:projectId,name:'AI-Team-Lab'}]};},
  projectConversations:async()=>({projectId,cursor:null,conversations:f.employees.slice(absent?1:0).map(e=>({id:e.chatId,projectId}))}),
  activeJob:async()=>({runtime:{known:true,state:active}})
 };
 const steps=[];
 const result=await confirmMacLabLive(s,client,{step:async(name,fn)=>{steps.push(name);return fn();}});
 assert.equal(projectReads,1);assert.deepEqual(steps.slice(0,4),['provider_runtime','provider_accounts','provider_projects','project_chat_membership']);
 assert.equal(result.code,'LAB_SESSIONS_VERIFIED');
 assert.equal(result.liveMembershipVerified,true);
 assert.doesNotMatch(JSON.stringify(result),/fixture-token|22222222/);
 active='busy';assert.equal((await confirmMacLabLive(s,client)).code,'LAB_ACTIVITY_BUSY');
 absent=true;assert.equal((await confirmMacLabLive(s,client)).code,'LAB_LIVE_MEMBERSHIP_UNVERIFIED');
 extra=true;assert.equal((await confirmMacLabLive(s,client)).code,'LAB_ACCOUNT_NOT_READY');
});

test('Mac preflight reports actionable transport failures without echoing raw error content',()=>{
 assert.deepEqual(summarizeMacLabError(new DOMException('secret data','TimeoutError')),{code:'LAB_PROVIDER_TIMEOUT'});
 assert.deepEqual(summarizeMacLabError(new Error('chatdock_http_503')),{code:'LAB_PROVIDER_HTTP_ERROR',httpStatus:503});
 assert.deepEqual(summarizeMacLabError(new TypeError('raw secret',{cause:{code:'ECONNREFUSED'}})),
  {code:'LAB_PROVIDER_CONNECTION_FAILED',networkCode:'ECONNREFUSED'});
 assert.deepEqual(summarizeMacLabError(new Error('raw secret')),{code:'LAB_PREFLIGHT_STOPPED'});
});

test('existing chats are selected only after membership and only while activity is not busy',async t=>{
 const f=fixture(t),s=readMacLabIdentity(f.lab,f.qa),opened=[];
 let active=null,busy=false;
 const client={
  runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{persistentRequestIds:true,
    verifiedCompletion:true,jobReconciliation:true,modelModeSelection:true,modelModes:['instant']}}),
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]}),
  projects:async()=>({projects:[{id:projectId,name:'AI-Team-Lab'}]}),
  projectConversations:async()=>({projectId,cursor:null,conversations:f.employees.map(e=>({id:e.chatId,projectId}))}),
  activeJob:async (_account,id)=>busy&&id===s.employees[0].conversationId?{runtime:{known:true,state:'busy'}}:
   {runtime:{known:active===id,state:active===id?'idle':'unknown'}}
 };
 const selectVerifiedChat=async e=>{opened.push(e.actor);active=e.conversationId;return true;};
 const ok=await confirmMacLabLive(s,client,{selectVerifiedChat});
 assert.equal(ok.code,'LAB_SESSIONS_VERIFIED');
 assert.deepEqual(opened,['A','B','C']);
 busy=true;opened.length=0;
 const halted=await confirmMacLabLive(s,client,{selectVerifiedChat});
 assert.equal(halted.code,'LAB_ACTIVITY_BUSY');
 assert.deepEqual(opened,[]);
});
test('explicit local setup creates only missing roles and does not mark employees onboarded',t=>{
 const f=fixture(t),s=readMacLabIdentity(f.lab,f.qa);
 const roles=new DatabaseSync(join(f.data,'role-profiles.sqlite'));
 roles.exec("CREATE TABLE team_role_profiles(project_key TEXT,role TEXT,revision INTEGER,data TEXT,PRIMARY KEY(project_key,role));"+
  "INSERT INTO team_role_profiles VALUES('ai-team-lab','developer',9,'custom');"+
  "INSERT INTO team_role_profiles VALUES('other','lead',3,'untouched')");
 roles.close();
 assert.deepEqual(prepareLocalLabRoles(s),['lead']);
 assert.deepEqual(prepareLocalLabRoles(s),[]);
 const after=new DatabaseSync(join(f.data,'role-profiles.sqlite'),{readOnly:true});
 assert.equal(after.prepare("SELECT data FROM team_role_profiles WHERE project_key='ai-team-lab' AND role='developer'").get().data,'custom');
 assert.equal(after.prepare("SELECT data FROM team_role_profiles WHERE project_key='other' AND role='lead'").get().data,'untouched');
 after.close();
 assert.deepEqual(readLocalLabReadiness(s).onboardingCurrent,[]);
 assert.deepEqual(readLocalLabReadiness(s).onboardingIssues.map(x=>x.reason),Array(3).fill('receipt_missing'));
});
