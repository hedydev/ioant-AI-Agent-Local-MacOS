import {createHash} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
// The trusted writer must enforce canonical workspace containment, reject
// symlinks and hardlinks, and serialize writes with revocation and settlement.
export function createTeamSourcePatch({authorize,withWriteLease,inspectWorkspace,authorizePath,readFile,compareAndWrite}={}){
 if([authorize,withWriteLease,inspectWorkspace,authorizePath,readFile,compareAndWrite].some(f=>typeof f!=='function'))throw Error('patch_dependencies_required');
 return async function patch(principal,{scope,path,expectedCommit,expectedDigest,before,after}={}){
  if(typeof path!=='string'||path.length>512||path.startsWith('/')||path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git')||/[\x00-\x1f]/.test(path)||!/^[a-f0-9]{40,64}$/.test(expectedCommit??'')||!/^[a-f0-9]{64}$/.test(expectedDigest??'')||typeof before!=='string'||!before.length||typeof after!=='string'||before===after||Buffer.byteLength(before)+Buffer.byteLength(after)>131072)throw Error('invalid_patch_request');
  const lease=await authorize(principal,scope);
  return withWriteLease(lease,async()=>{
   const current=await authorize(principal,scope),proof=await inspectWorkspace(current);
   if(proof?.verified!==true||proof.id!==current.workspaceId||proof.commit!==expectedCommit||await authorizePath(current,path)!==true)throw Error('patch_access_denied');
   const source=await readFile(current,path);
   if(typeof source!=='string'||Buffer.byteLength(source)>1048576||source.includes('\0')||digest(source)!==expectedDigest)throw Error('patch_source_changed');
   const index=source.indexOf(before);
   if(index<0||source.indexOf(before,index+1)>=0)throw Error('patch_match_not_unique');
   const next=source.slice(0,index)+after+source.slice(index+before.length);
   if(Buffer.byteLength(next)>1048576)throw Error('patch_result_too_large');
   await authorize(principal,scope);
   const result=await compareAndWrite(current,path,{expectedDigest,content:next});
   if(result?.verified!==true||result.digest!==digest(next))throw Error('patch_write_unverified');
   return {path,commit:expectedCommit,previousDigest:expectedDigest,digest:result.digest};
  });
 };
}
