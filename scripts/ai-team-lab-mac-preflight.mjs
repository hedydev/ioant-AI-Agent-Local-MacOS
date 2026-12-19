import {DatabaseSync} from 'node:sqlite';
import {constants,openSync,closeSync,fstatSync,readFileSync,lstatSync,realpathSync,existsSync} from 'node:fs';
import {resolve,join,dirname,basename} from 'node:path';
import {inspectProviderRuntime,inspectProviderActivity,verifyChatDockMemberships} from '../console/team-chatdock-verification.mjs';
import {DEVELOPMENT_POLICY_REVISION} from '../console/team-development-policy.mjs';

export const labKey='ai-team-lab';
export const qaPort=38479;
const employeeIds={A:['lab-developer-a','developer'],B:['lab-developer-b','developer'],C:['lab-lead','lead']};
const validId=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const ensure=(v,code)=>{if(!v)throw Error(code);};
export function safeDirectory(input){
 const path=resolve(input),s=lstatSync(path);
 ensure(s.isDirectory()&&!s.isSymbolicLink(),'LAB_DIRECTORY_UNSAFE');
 const actual=realpathSync(path);
 ensure(actual===join(realpathSync(dirname(path)),basename(path)),'LAB_DIRECTORY_UNSAFE');
 return actual;
}
function readJSON(dir,file){
 const fd=openSync(join(dir,file),constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const s=fstatSync(fd);ensure(s.isFile()&&s.size>0&&s.size<=2*1024*1024,'LAB_FILE_UNSAFE');
  return JSON.parse(readFileSync(fd,'utf8'));
 }finally{closeSync(fd);}
}
function sqlite(dir,file,fn,missing=null){
 const path=join(dir,file);
 if(!existsSync(path))return missing;
 const s=lstatSync(path);
 ensure(s.isFile()&&!s.isSymbolicLink()&&realpathSync(path)===path,'LAB_DATABASE_UNSAFE');
 const db=new DatabaseSync(path,{readOnly:true});
 try{db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=3000');return fn(db);}
 finally{db.close();}
}
const table=(db,name)=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);

export function readMacLabIdentity(input,qa){
 const lab=safeDirectory(input),data=safeDirectory(join(lab,'team-data'));
 const receipt=readJSON(lab,'enrollment-result.json'),config=readJSON(lab,'projects.json');
 const journal=readJSON(data,'lab-enrollment.json');
 const providerProjectId=receipt.projectId;
 ensure(receipt.passed===true&&receipt.count===3&&receipt.project==='AI-Team-Lab'&&receipt.automaticDispatchEnabled===false&&
  receipt.nativeMcpEnabled===false&&/^g-p-[a-f0-9]{32}$/.test(providerProjectId??'')&&
  config?.projects?.length===1&&config.projects[0]?.projectKey===labKey&&config.projects[0]?.label==='AI-Team-Lab'&&
  journal?.projectId===providerProjectId,'LAB_ENROLLMENT_UNVERIFIED');
 ensure(Array.isArray(receipt.employees)&&receipt.employees.length===3&&new Set(receipt.employees.map(e=>e.actor)).size===3&&
  new Set(receipt.employees.map(e=>e.chatId)).size===3,'LAB_ROSTER_UNVERIFIED');
 const members=sqlite(data,'members.sqlite',db=>db.prepare('SELECT id,role,generation,session_key,state FROM team_members WHERE project_key=?').all(labKey),[]);
 ensure(members.length===3,'LAB_ROSTER_UNVERIFIED');
 const employees=Object.entries(employeeIds).map(([actor,[id,role]])=>{
  const e=receipt.employees.find(e=>e.actor===actor),m=members.find(m=>m.id===id);
  ensure(e?.bound===true&&e.memberId===id&&e.role===role&&validId(e.chatId)&&Number.isSafeInteger(e.generation)&&e.generation>=1&&
   m?.role===role&&m.session_key===e.chatId&&m.generation===e.generation&&['idle','working','waiting'].includes(m.state)&&
   journal.slots?.[actor]?.conversationId===e.chatId,'LAB_BINDING_UNVERIFIED');
  return {actor,id,role,generation:e.generation,conversationId:e.chatId};
 });
 ensure(validId(journal.accountId),'LAB_PROVIDER_SCOPE_UNVERIFIED');
 let runtime=null;
 if(qa){
  const dir=safeDirectory(qa),ready=readJSON(dir,'qa-ready.json'),state=readJSON(dir,'state.json');
  ensure(basename(dir)==='chatdock-live03-i1DwgQ'&&ready.port===qaPort&&ready.profileId===journal.accountId&&
   typeof state.providerToken==='string'&&state.providerToken.length>=20&&!/[\r\n]/.test(state.providerToken),'LAB_QA_SCOPE_UNVERIFIED');
  runtime={dir,port:qaPort,token:state.providerToken};
 }
 return {data,employees,providerProjectId,accountId:journal.accountId,runtime};
}
export function readLocalLabReadiness(s){
 const registry=sqlite(s.data,'chat-registry.sqlite',db=>{
  if(!['chat_projects','managed_chats','chat_verifications'].every(n=>table(db,n)))return [];
  const p=db.prepare('SELECT provider_project_id FROM chat_projects WHERE project_key=?').get(labKey);
  if(p?.provider_project_id!==s.providerProjectId)return [];
  return s.employees.filter(e=>!!db.prepare(`SELECT 1 FROM managed_chats c JOIN chat_verifications v ON c.chat_id=v.chat_id
   WHERE c.project_key=? AND c.chat_id=? AND c.member_id=? AND c.generation=? AND v.generation=? AND v.account_id=?`)
   .get(labKey,e.conversationId,e.id,e.generation,e.generation,s.accountId)).map(e=>e.actor);
 },[]);
 const revisions=sqlite(s.data,'role-profiles.sqlite',db=>table(db,'team_role_profiles')?
  db.prepare('SELECT role,revision FROM team_role_profiles WHERE project_key=?').all(labKey):[],[]);
 const current=sqlite(s.data,'onboarding-receipts.sqlite',db=>{
  if(!table(db,'onboarding_receipts')||!db.prepare('PRAGMA table_info(onboarding_receipts)').all().some(c=>c.name==='policy_revision'))return [];
  return s.employees.filter(e=>{
   const revision=revisions.find(r=>r.role===e.role)?.revision;
   return revision!==undefined&&!!db.prepare(`SELECT 1 FROM onboarding_receipts
    WHERE project=? AND member=? AND generation=? AND profile_revision=? AND policy_revision=? AND ack_at IS NOT NULL`)
    .get(labKey,e.id,e.generation,revision,DEVELOPMENT_POLICY_REVISION);
  }).map(e=>e.actor);
 },[]);
 return {registryVerified:registry,onboardingCurrent:current};
}
export async function confirmMacLabLive(s,client){
 const caps=inspectProviderRuntime(await client.runtime());
 const accounts=(await client.accounts()).accounts??[];
 if(accounts.length!==1||accounts[0]?.id!==s.accountId||accounts[0]?.profileId!==s.accountId||
    accounts[0]?.authorized!==true||accounts[0]?.state!=='ready')return {code:'LAB_ACCOUNT_NOT_READY'};
 if(!caps.compatible||!caps.ready||!caps.persistentRequestIds||!caps.verifiedCompletion||!caps.jobReconciliation||!caps.instantSelectionSupported)
  return {code:'LAB_PROVIDER_NOT_READY'};
 const matches=(await client.projects(s.accountId)).projects?.filter(p=>p.name==='AI-Team-Lab')??[];
 if(matches.length!==1||matches[0].id!==s.providerProjectId)return {code:'LAB_PROVIDER_PROJECT_UNVERIFIED'};
 const result=await verifyChatDockMemberships(client,{accountId:s.accountId,projectId:s.providerProjectId,
  conversationIds:s.employees.map(e=>e.conversationId)});
 if(!result.verified)return {code:'LAB_LIVE_MEMBERSHIP_UNVERIFIED'};
 const rows=[];
 for(const e of s.employees)rows.push({actor:e.actor,activity:inspectProviderActivity(await client.activeJob(s.accountId,e.conversationId))});
 return {code:rows.every(r=>r.activity==='idle')?'LAB_SESSIONS_VERIFIED':'LAB_ACTIVITY_NOT_IDLE',liveMembershipVerified:true,employees:rows};
}
