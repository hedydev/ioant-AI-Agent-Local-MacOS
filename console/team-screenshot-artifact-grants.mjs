import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';

const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const n=x=>Number.isSafeInteger(x)&&x>0;
const hex=(x,len)=>typeof x==='string'&&x.length===len&&/^[0-9a-f]+$/.test(x);
const contentFields=['projectKey','artifactId','messageId','memberId','generation','taskId','taskRevision','branch','commit','path','sha256','size','mime','reviewId'];
const branch=x=>typeof x==='string'&&x.length<=128&&/^[A-Za-z0-9_-]+(?:[/.][A-Za-z0-9_-]+)*$/.test(x)&&!x.endsWith('.lock');
function normalized(x){
 if(!x||Object.keys(x).length!==contentFields.length||!contentFields.every(k=>Object.hasOwn(x,k))||
   ![x.projectKey,x.artifactId,x.messageId,x.memberId,x.taskId,x.reviewId].every(key)||!n(x.generation)||!n(x.taskRevision)||
   !branch(x.branch)||!hex(x.commit,40)||!hex(x.sha256,64)||!n(x.size)||x.size>1024*1024||
   typeof x.path!=='string'||x.path.length>240||!/^artifacts\/screenshots\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.(?:png|jpe?g)$/i.test(x.path)||
   x.mime!==(/\.png$/i.test(x.path)?'image/png':'image/jpeg'))
  throw Error('screenshot_artifact_grant_invalid');
 return Object.freeze(Object.fromEntries(contentFields.map(k=>[k,x[k]])));
}
export function openScreenshotArtifactGrants(file,{verifyApproval,clock=Date.now}){
 if(typeof verifyApproval!=='function')throw Error('screenshot_grant_authority_required');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS screenshot_artifact_grants(project TEXT NOT NULL,artifact TEXT NOT NULL,proof TEXT NOT NULL,digest TEXT NOT NULL,issued_at INTEGER NOT NULL,revoked_at INTEGER,PRIMARY KEY(project,artifact));');
 const select=db.prepare('SELECT * FROM screenshot_artifact_grants WHERE project=? AND artifact=?');
 const view=r=>r?{...JSON.parse(r.proof),approved:r.revoked_at===null}:null;
 return {
  async grant(proof,principal){
   const p=normalized(proof);
   if(await verifyApproval({action:'grant',proof:p,principal})!==true)throw Error('screenshot_grant_denied');
   const payload=JSON.stringify(p),digest=createHash('sha256').update(payload).digest('hex');
   db.exec('BEGIN IMMEDIATE');
   try{
    const prior=select.get(p.projectKey,p.artifactId);
    if(prior){
     if(prior.digest!==digest||prior.revoked_at!==null)throw Error('screenshot_grant_scope_changed');
    }else db.prepare('INSERT INTO screenshot_artifact_grants VALUES(?,?,?,?,?,NULL)').run(p.projectKey,p.artifactId,payload,digest,clock());
    const out=view(select.get(p.projectKey,p.artifactId));db.exec('COMMIT');return out;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  async revoke({projectKey,artifactId},principal){
   if(!key(projectKey)||!key(artifactId))throw Error('screenshot_grant_scope_changed');
   const existing=select.get(projectKey,artifactId);
   if(!existing)return null;
   const proof=normalized(JSON.parse(existing.proof));
   if(await verifyApproval({action:'revoke',proof,principal})!==true)throw Error('screenshot_grant_denied');
   db.prepare('UPDATE screenshot_artifact_grants SET revoked_at=? WHERE project=? AND artifact=? AND digest=? AND revoked_at IS NULL')
     .run(clock(),projectKey,artifactId,existing.digest);
   return view(select.get(projectKey,artifactId));
  },
  lookup({projectKey,artifactId}){return key(projectKey)&&key(artifactId)?view(select.get(projectKey,artifactId)):null;},
  close(){db.close();}
 };
}
