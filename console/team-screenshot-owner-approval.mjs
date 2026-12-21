import {createApprovedGitScreenshotResolver} from './team-git-screenshot-artifacts.mjs';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';

const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const pos=x=>Number.isSafeInteger(x)&&x>0;
const fields=['projectKey','artifactId','messageId','memberId','generation','senderChatId','recipientId','recipientGeneration',
 'recipientChatId','accountId','providerProjectId','taskId','taskRevision','branch','commit','path','mime','size','sha256'];
const requestFields=['projectKey','artifactId','messageId','memberId','generation','senderChatId','recipientId','recipientGeneration',
 'recipientChatId','accountId','providerProjectId'];
const same=(a,b,keys)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
const deny=code=>{throw Error(code);};
function canonical(x){
 if(!x||!['projectKey','artifactId','messageId','memberId','senderChatId','recipientId','recipientChatId','accountId','providerProjectId','taskId'].every(k=>id(x[k]))||
  x.memberId===x.recipientId||x.senderChatId===x.recipientChatId||!pos(x.generation)||!pos(x.recipientGeneration)||!pos(x.taskRevision)||
  !pos(x.size)||x.size>1024*1024||!hex(x.commit,40)||!hex(x.sha256,64)||
  typeof x.branch!=='string'||x.branch.length>128||!/^[A-Za-z0-9_-]+(?:[/.][A-Za-z0-9_-]+)*$/.test(x.branch)||x.branch.endsWith('.lock')||
  typeof x.path!=='string'||x.path.length>240||!/^artifacts\/screenshots\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.(?:png|jpe?g)$/i.test(x.path)||
  x.mime!==(/\.png$/i.test(x.path)?'image/png':'image/jpeg'))deny('screenshot_review_invalid');
 return Object.fromEntries(fields.map(k=>[k,x[k]]));
}

// resolveCandidate MUST load from the project task, immutable Git evidence and current mailbox bindings.
// Callers pass an opaque ID only. authorizeOwner MUST use server-authenticated operator context.
export function openScreenshotApproval(file,{authorizeOwner,allowProject,resolveCandidate,clock=Date.now}={}){
 if([authorizeOwner,allowProject,resolveCandidate].some(f=>typeof f!=='function'))deny('screenshot_review_not_configured');
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS screenshot_reviews(project TEXT NOT NULL,artifact TEXT NOT NULL,id TEXT NOT NULL UNIQUE,proof TEXT NOT NULL,digest TEXT NOT NULL,state TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(project,artifact));");
 const select=db.prepare('SELECT * FROM screenshot_reviews WHERE project=? AND artifact=?');
 const selected=(p,a)=>id(p)&&id(a)?select.get(p,a):null;
 const view=r=>r?{reviewId:r.id,digest:r.digest,state:r.state,updatedAt:r.updated,...JSON.parse(r.proof)}:null;
 const owner=async(projectKey,principal)=>{
  if(!id(projectKey)||await allowProject(projectKey)!==true||await authorizeOwner({projectKey,principal})!==true)
   deny('screenshot_review_denied');
 };
 const load=async(projectKey,artifactId)=>{
  if(!id(artifactId))deny('screenshot_review_invalid');
  const p=canonical(await resolveCandidate({projectKey,artifactId}));
  if(p.projectKey!==projectKey||p.artifactId!==artifactId)deny('screenshot_review_scope_changed');
  return p;
 };
 const proofFor=async(projectKey,artifactId)=>{
  try{return await load(projectKey,artifactId);}catch{return null;}
 };
 const current=(p,a,r,state)=>{const v=selected(p,a);return v?.id===r.id&&v.digest===r.digest&&v.state===state;};
 return {
  async prepare(principal,{projectKey,artifactId}={}){
   await owner(projectKey,principal);
   const p=await load(projectKey,artifactId),proof=JSON.stringify(p);
   const digest=createHash('sha256').update(proof).digest('hex');
   await owner(projectKey,principal);
   db.prepare("INSERT OR IGNORE INTO screenshot_reviews VALUES(?,?,?,?,?,'pending',?)").run(projectKey,artifactId,randomUUID(),proof,digest,clock());
   const row=selected(projectKey,artifactId);
   if(row.digest!==digest)deny('screenshot_review_scope_changed');
   return view(row);
  },
  async decide(principal,{projectKey,artifactId,reviewId,expectedDigest,decision}={}){
   await owner(projectKey,principal);
   const row=selected(projectKey,artifactId);
   if(!row||row.id!==reviewId||row.digest!==expectedDigest||!['approve','reject','revoke'].includes(decision))deny('screenshot_review_stale');
   const next={approve:'approved',reject:'rejected',revoke:'revoked'}[decision];
   const from=decision==='revoke'?'approved':'pending';
   if(row.state===next)return view(row);
   if(row.state!==from)deny('screenshot_review_stale');
   if(decision==='approve'&&!same(await proofFor(projectKey,artifactId),JSON.parse(row.proof),fields))
    deny('screenshot_review_scope_changed');
   await owner(projectKey,principal);
   if(db.prepare('UPDATE screenshot_reviews SET state=?,updated=? WHERE project=? AND artifact=? AND id=? AND digest=? AND state=?')
    .run(next,clock(),projectKey,artifactId,reviewId,expectedDigest,from).changes!==1)deny('screenshot_review_stale');
   return view(selected(projectKey,artifactId));
  },
  async list(principal,projectKey){
   try{await owner(projectKey,principal);}catch{return [];}
   return db.prepare("SELECT * FROM screenshot_reviews WHERE project=? ORDER BY state='pending' DESC,updated DESC,id LIMIT 50")
    .all(projectKey).map(row=>{
     const r=view(row);
     return {projectKey:r.projectKey,artifactId:r.artifactId,reviewId:r.reviewId,digest:r.digest,state:r.state,
      updatedAt:r.updatedAt,messageId:r.messageId,memberId:r.memberId,recipientId:r.recipientId,generation:r.generation,
      recipientGeneration:r.recipientGeneration,taskId:r.taskId,taskRevision:r.taskRevision,branch:r.branch,
      commit:r.commit,name:r.path.split('/').at(-1),mime:r.mime,size:r.size,sha256:r.sha256};
    });
  },
  async approved(input){
   const {projectKey,artifactId}=input??{};
   if(!id(projectKey)||!id(artifactId)||await allowProject(projectKey)!==true)return null;
   const row=selected(projectKey,artifactId);
   if(row?.state!=='approved')return null;
   const p=JSON.parse(row.proof);
   if(!same(input,p,requestFields)||!same(await proofFor(projectKey,artifactId),p,fields)||
      await allowProject(projectKey)!==true||!current(projectKey,artifactId,row,'approved'))return null;
   return {...p,reviewId:row.id,approved:true};
  },
  close(){db.close();}
 };
}

export function createOwnerApprovedScreenshotResolver({reviews,...gitOptions}){
 if(typeof reviews?.approved!=='function')deny('screenshot_review_not_configured');
 return async input=>{
  const snapshot={...input};
  const a=await reviews.approved(snapshot);
  if(!a)deny('screenshot_review_unavailable');
  const read=createApprovedGitScreenshotResolver({...gitOptions,lookupApproval:async ref=>{
   if(!same(ref,snapshot,['projectKey','artifactId']))return null;
   const fresh=await reviews.approved(snapshot);
   return fresh?.reviewId===a.reviewId?fresh:null;
  }});
  const artifact=await read(snapshot);
  return {...artifact,revalidate:async()=> (await reviews.approved(snapshot))?.reviewId===a.reviewId};
 };
}
