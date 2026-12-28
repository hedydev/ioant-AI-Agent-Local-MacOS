import {mkdirSync,lstatSync,writeFileSync,readFileSync,renameSync,chmodSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openTeamSecretaryQueue} from './team-secretary-queue.mjs';
const PROJECT=/^[A-Za-z0-9_-]{1,128}$/;
const WORKER_ID='dot-wow';
const COMPLEX=new Set(['reason.text','reason.visual','review.delivery']);

// A deliberately narrow, explicit pilot. The owner-local worker file grants
// access to a task queue, not desktop, browser, Git or shell authority.
export function writeSecretaryWorkerGrant(root,projects,{requireSettings=false}={}){
 if(!isAbsolute(root)||!Array.isArray(projects)||projects.some(p=>typeof p!=='string'||!PROJECT.test(p)))throw Error('secretary_pilot_invalid');
 mkdirSync(root,{recursive:true,mode:0o700});
 const meta=lstatSync(root);
 if(!meta.isDirectory()||meta.isSymbolicLink()||meta.uid!==process.getuid()||meta.mode&0o077)throw Error('secretary_directory_not_private');
 const stable=[...new Set(projects)].sort();
 const file=join(root,'worker-grant.json'),temporary=join(root,'.worker-grant-'+randomUUID());
 try {const st=lstatSync(file);if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||st.mode&0o077)throw Error('secretary_grant_not_private');}
 catch(e){if(e.code!=='ENOENT')throw e;}
 writeFileSync(temporary,JSON.stringify({schemaVersion:1,workerId:WORKER_ID,projects:stable,requireSettings:requireSettings===true})+'\n',{mode:0o600,flag:'wx'});
 renameSync(temporary,file);return stable;
}
export function openTeamSecretaryIngress({root,projects,policy,members,tasks,verifyEvidence,requireBoundText=false,allowNew=()=>true}={}){
 if(!Array.isArray(projects)||!projects.length||typeof policy!=='function'||!members||!tasks)throw Error('secretary_ingress_dependencies_required');
 const allowed=new Set(projects),cap=Symbol('secretary-internal-actor');
 const inScope=async project=>allowed.has(project)&&(await policy(project))?.authorized===true;
 writeSecretaryWorkerGrant(root,projects,{requireSettings:requireBoundText});
 const internal=(project,kind,id,generation,sessionKey)=>({[cap]:true,verified:true,project,kind,id,generation,sessionKey});
 const owner=p=>internal(p,'owner','project-owner',0);
 const employee=(p,m)=>internal(p,'employee',m.id,m.generation,m.session_key);
 const current=principal=>{
  if(principal?.[cap]!==true)return null;
  if(principal.kind==='owner')return principal;
  const match=members.get(principal.project,principal.id);
  return match&&match.generation===principal.generation&&match.session_key===principal.sessionKey&&['idle','working','waiting'].includes(match.state)?principal:null;
 };
 const validRef=(p,ref)=>{if(ref==='project:'+p)return true;try{return !!tasks.get(p,ref);}catch{return false;}};
 const queue=openTeamSecretaryQueue(join(root,'secretary.sqlite'),{
  settingsRequired:requireBoundText,allowNew,
  resolveActor:async p=>current(p),authorize:async actor=>inScope(actor.project),
  verifyTaskRef:async (actor,r)=>{
   if(!COMPLEX.has(r.action)||!validRef(actor.project,r.taskRef)||requireBoundText&&(r.action!=='reason.text'||typeof r.inputText!=='string'))return false;
   if(actor.kind==='owner')return true;
   const m=members.get(actor.project,actor.id);
   return !!m&&m.generation===actor.generation&&(m.task_id===r.taskRef||m.role==='lead'&&r.taskRef==='project:'+actor.project);
  },
  verifyEvidence:async (actor,row)=>typeof verifyEvidence==='function'&&await verifyEvidence(actor,row)===true
 });
 chmodSync(join(root,'secretary.sqlite'),0o600);
 function employeeActor(identity){
  if(identity?.verified!==true||!allowed.has(identity.projectKey))throw Error('secretary_actor_denied');
  const m=members.get(identity.projectKey,identity.memberId);
  if(!m||m.generation!==identity.generation||m.session_key!==identity.sessionKey)throw Error('secretary_actor_denied');
  return employee(identity.projectKey,m);
 }
 return {
  // These wrappers are private service methods. Only the authenticated
  // operator route may call owner methods; request bodies never grant roles.
  ownerSubmit:(p,r)=>queue.submit(owner(p),p,r),
  ownerSettings:p=>queue.settings(owner(p),p),
  ownerUpdateSettings:(p,input)=>queue.updateSettings(owner(p),p,input),
  ownerList:(p,input)=>queue.list(owner(p),p,input),
  ownerReview:(p,id,input)=>queue.review(owner(p),p,id,input),
  ownerStatus:(p,id)=>queue.status(owner(p),p,id),
  ownerAccept:(p,id,input)=>queue.accept(owner(p),p,id,input),
  employeeSubmit:(identity,r,channel='team')=>queue.submit(employeeActor(identity),identity.projectKey,r,{channel}),
  employeeStatus:(identity,id)=>queue.status(employeeActor(identity),identity.projectKey,id),
  activeCount:p=>queue.activeCount(p),
  isEnabled:p=>allowed.has(p),
  close:()=>queue.close()
 };
}
