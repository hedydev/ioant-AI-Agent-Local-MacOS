import {isAbsolute} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createApprovedGitScreenshotResolver,inspectGitScreenshotManifest} from './team-git-screenshot-artifacts.mjs';
import {resolveScreenshotEmployeeBindings} from './team-employee-screenshot-bindings.mjs';

const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const sha=(x,n)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const ready=new Set(['tests_failed','changes_requested','tests_missing','ready_for_review','ready_for_acceptance']);
const fields=['artifactId','messageId','taskId','taskRevision','branch','commit','path','sha256','mime','size'];
const same=(a,b,scan)=>!!a&&!!b&&scan.every(k=>a[k]===b[k]);

export function openPilotScreenshotEvidence(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS screenshot_pilot_evidence(project TEXT NOT NULL,artifact TEXT NOT NULL,content_key TEXT NOT NULL,proof TEXT NOT NULL,PRIMARY KEY(project,artifact),UNIQUE(project,content_key));');
 const find=db.prepare('SELECT proof FROM screenshot_pilot_evidence WHERE project=? AND artifact=?');
 const byKey=db.prepare('SELECT proof FROM screenshot_pilot_evidence WHERE project=? AND content_key=?');
 const count=db.prepare('SELECT count(*) n FROM screenshot_pilot_evidence WHERE project=?');
 return {get(p,a){const row=find.get(p,a);return row?JSON.parse(row.proof):null;},
  register(p,proof){
   const contentKey=createHash('sha256').update(JSON.stringify(proof)).digest('hex');
   db.exec('BEGIN IMMEDIATE');
   try{
    const prior=byKey.get(p,contentKey);
    if(prior){db.exec('COMMIT');return JSON.parse(prior.proof);}
    if(count.get(p).n>=64)throw Error('screenshot_pilot_evidence_limit');
    const row={...proof,artifactId:randomUUID()};
    db.prepare('INSERT INTO screenshot_pilot_evidence VALUES(?,?,?,?)').run(p,row.artifactId,contentKey,JSON.stringify(row));
    db.exec('COMMIT');return row;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },close(){db.close();}
 };
}

// One explicit project and locally registered immutable artifact references.
// No object from the employee tool or HTTP approval can add or mutate an entry.
export function createProjectScreenshotPilot({projectKey,artifacts=[],evidence=null,authorizeOwner,allowQaProject=async()=>false,workspaceRoot,stores,git,inspectCheckpoint}={}){
 if(!key(projectKey)||!Array.isArray(artifacts)||artifacts.length>32||
    typeof authorizeOwner!=='function'||typeof inspectCheckpoint!=='function'||typeof git?.inspect!=='function'||
    !isAbsolute(workspaceRoot??'')||!stores?.tasks||!stores.mailbox||!stores.workspaces||!stores.chatRegistry||!stores.members)
  throw Error('screenshot_pilot_configuration_invalid');
 const entries=new Map();
 for(const a of artifacts){
  if(!a||Object.keys(a).length!==fields.length||!fields.every(k=>Object.hasOwn(a,k))||
     ![a.artifactId,a.messageId,a.taskId].every(key)||entries.has(a.artifactId)||!positive(a.taskRevision)||!positive(a.size)||a.size>1024*1024||
     typeof a.branch!=='string'||a.branch.length>128||!/^[A-Za-z0-9_-]+(?:[/.][A-Za-z0-9_-]+)*$/.test(a.branch)||a.branch.endsWith('.lock')||
     !sha(a.commit,40)||!sha(a.sha256,64)||typeof a.path!=='string'||a.path.length>240||
     !/^artifacts\/screenshots\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.(?:png|jpe?g)$/i.test(a.path)||
     a.mime!==(/\.png$/i.test(a.path)?'image/png':'image/jpeg'))throw Error('screenshot_pilot_artifact_invalid');
  entries.set(a.artifactId,Object.freeze({...a}));
 }
 // Never use employee text, untrusted filesystem paths, or a fallback to a different repository.
 const participantKeys=['memberId','generation','senderChatId','recipientId','recipientGeneration','recipientChatId','accountId','providerProjectId'];
 async function snapshotEntry(a){
  if(!a)return null;
  const t=stores.tasks.get(projectKey,a.taskId),m=stores.mailbox.get(projectKey,a.messageId);
  if(t?.revision!==a.taskRevision||!m||m.sender!==t.memberId)return null;
  const sender=stores.members.get(projectKey,m.sender),recipient=stores.members.get(projectKey,m.recipient);
  const account=sender?.session_key&&stores.chatRegistry.verification(projectKey,sender.session_key)?.account_id;
  const chatProject=stores.chatRegistry.listProjects().find(x=>x.project_key===projectKey)?.provider_project_id;
  if(!account||!chatProject||!recipient?.session_key)return null;
  const scope={teamProjectId:projectKey,accountId:account,providerProjectId:chatProject,senderMemberId:sender.id,
   senderGeneration:sender.generation,recipientMemberId:recipient.id,recipientGeneration:recipient.generation,recipientChatId:recipient.session_key};
  if(!resolveScreenshotEmployeeBindings(stores,scope))return null;
  const cp=await inspectCheckpoint(projectKey,{id:a.taskId,expectedRevision:a.taskRevision,reason:'handoff_gate'});
  if(!ready.has(cp?.state)||cp.clean!==true||cp.hasCommittedChanges!==true||(a.commit!==undefined&&cp.commit!==a.commit)||!sha(cp.commit,40)||
     cp.taskId!==a.taskId||cp.taskRevision!==a.taskRevision||cp.memberId!==sender.id||cp.generation!==sender.generation)return null;
  const matching=w=>w.state==='active'&&w.dispatch_id===cp.dispatchId&&w.task_id===a.taskId&&(a.branch===undefined||w.branch===a.branch)&&
   w.member_id===sender.id&&w.generation===sender.generation&&w.project_key===projectKey;
  const rows=stores.workspaces.list(projectKey).filter(matching);
  if(rows.length!==1)return null;
  const w=rows[0], verified=await git.inspect(w),current=stores.workspaces.get(projectKey,w.id);
  if(!verified?.verified||verified.projectKey!==projectKey||verified.id!==w.id||verified.dispatchId!==cp.dispatchId||
     verified.branch!==w.branch||verified.commit!==cp.commit||!current||!matching(current)||current.path!==w.path||
     current.updated_at!==w.updated_at||!resolveScreenshotEmployeeBindings(stores,scope)||
     !same(stores.mailbox.get(projectKey,a.messageId),m,['id','sender','recipient'])||
     !same(stores.tasks.get(projectKey,a.taskId),t,['id','memberId','revision','state']))return null;
  const liveSender=stores.members.get(projectKey,sender.id);
  if(liveSender?.session_key!==sender.session_key)return null;
  const proof={...a,projectKey,branch:w.branch,commit:cp.commit,memberId:sender.id,generation:sender.generation,senderChatId:sender.session_key,
   recipientId:recipient.id,recipientGeneration:recipient.generation,recipientChatId:recipient.session_key,accountId:account,providerProjectId:chatProject};
  if(a.memberId&&!same(a,proof,participantKeys))return null;
  return {workspace:w.path,proof};
 }
 const snapshot=artifactId=>snapshotEntry(entries.get(artifactId)??evidence?.get(projectKey,artifactId));
 const eventKeys=['projectKey','artifactId','messageId','memberId','generation','taskId','taskRevision','branch','commit'];
 const protectedResolve=async(project,request)=>{
  const snap=project===projectKey&&await snapshot(request.artifactId);
  return snap&&same(snap.proof,request,eventKeys)?snap:null;
 };
 async function saveEvidence({messageId,taskId,taskRevision,fileName},verify,authorization){
   if(!key(messageId)||!key(taskId)||!positive(taskRevision)||typeof fileName!=='string'||
      !/^[A-Za-z0-9][A-Za-z0-9._-]{0,90}\.(?:png|jpe?g)$/i.test(fileName))throw Error('screenshot_pilot_artifact_invalid');
   const initial=await snapshotEntry({messageId,taskId,taskRevision,path:'artifacts/screenshots/'+fileName});
   if(!initial||await verify(initial.proof)!==true)throw Error('screenshot_pilot_checkpoint_unverified');
   const pin=initial.proof;
   const manifest=await inspectGitScreenshotManifest({approvedRoot:workspaceRoot,repositoryPath:initial.workspace,
    branchName:pin.branch,commit:pin.commit,artifactPath:pin.path});
   const fresh=await snapshotEntry(pin);
   if(fresh?.workspace!==initial.workspace||await verify(fresh.proof)!==true)throw Error('screenshot_pilot_checkpoint_changed');
   return evidence.register(projectKey,{...pin,...manifest,...(authorization?{authorization}:{})});
 }
 const qaMatch=async(p,actor)=>{
  if(!p||!actor||p.projectKey!==projectKey||actor.projectKey!==projectKey||p.memberId!==actor.memberId||p.generation!==actor.generation||
     p.senderChatId!==actor.sessionKey||await allowQaProject(projectKey)!==true)return false;
  const sender=stores.members.get(projectKey,p.memberId),to=stores.members.get(projectKey,p.recipientId);
  const message=stores.mailbox.get(projectKey,p.messageId);
  return sender?.role==='qa'&&sender.generation===p.generation&&sender.session_key===p.senderChatId&&
   ['developer','lead'].includes(to?.role)&&to.generation===p.recipientGeneration&&to.session_key===p.recipientChatId&&
   message?.type==='test_result'&&message.sender===p.memberId&&message.recipient===p.recipientId;
 };
 const review={
  authorizeOwner:async x=>x.projectKey===projectKey&&await authorizeOwner(x)===true,
  async registerEvidence(principal,{projectKey:p,...refs}={}){
   if(!evidence||p!==projectKey||await authorizeOwner({projectKey,principal})!==true)throw Error('screenshot_review_denied');
   return saveEvidence(refs,async()=>await authorizeOwner({projectKey,principal})===true);
  },
  async registerQaEvidence(actor,refs={}){
   if(!evidence||actor?.projectKey!==projectKey||await allowQaProject(projectKey)!==true)throw Error('screenshot_qa_policy_denied');
   return saveEvidence(refs,p=>qaMatch(p,actor),'qa_project_policy');
  },
  async resolveQaAuthorized(input){
   if(input?.projectKey!==projectKey||!key(input.artifactId)||!evidence)return null;
   const record=evidence.get(projectKey,input.artifactId);
   if(record?.authorization!=='qa_project_policy')return null;
   const contextKeys=[...eventKeys.filter(x=>!['taskId','taskRevision','branch','commit'].includes(x)),...participantKeys];
   if(!same(input,record,contextKeys))throw Error('screenshot_qa_scope_denied');
   const actor={projectKey,memberId:record.memberId,generation:record.generation,sessionKey:record.senderChatId};
   const revalidate=async()=>{
    const current=await snapshot(record.artifactId);
    return !!current&&same(current.proof,record,[...contextKeys,'taskId','taskRevision','branch','commit','path','sha256','size','mime','authorization'])&&
     await qaMatch(current.proof,actor)===true;
   };
   const snap=await snapshot(record.artifactId);
   if(!snap||!await revalidate())throw Error('screenshot_qa_policy_denied');
   const read=createApprovedGitScreenshotResolver({approvedRoot:workspaceRoot,
    lookupApproval:async x=>x.projectKey===projectKey&&x.artifactId===record.artifactId&&await revalidate()?{...record,approved:true}:null,
    verifyCurrentTask:async x=>same(x,record,eventKeys)&&await revalidate(),
    resolveRepository:async p=>p===projectKey?{path:snap.workspace,projectKey,verified:true}:null});
   return {...await read(record),authorization:'qa_project_policy',revalidate};
  },
  async resolveCandidate({projectKey:p,artifactId}){
   if(p!==projectKey)return null;
   const snap=await snapshot(artifactId);
   if(!snap)return null;
   const verify=createApprovedGitScreenshotResolver({approvedRoot:workspaceRoot,
    lookupApproval:async x=>x.projectKey===p&&x.artifactId===artifactId?{...snap.proof,approved:true}:null,
    verifyCurrentTask:async scope=>(await protectedResolve(p,scope))?.workspace===snap.workspace,
    resolveRepository:async x=>x===p?{path:snap.workspace,projectKey:p,verified:true}:null});
   await verify(snap.proof); // byte-exact validation only, no approval, upload, or send.
   return snap.proof;
  },
  git:{approvedRoot:workspaceRoot,
   verifyCurrentTask:async input=>!!(await protectedResolve(input.projectKey,input)),
   // Repository selection must be from the same artifact, not merely the same project.
   async resolveRepository(p,input){
    const snap=input&&await protectedResolve(p,input);
    return snap?{projectKey:p,path:snap.workspace,verified:true}:null;
   }}
 };
 return Object.freeze(review);
}
