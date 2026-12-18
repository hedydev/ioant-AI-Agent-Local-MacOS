import {createHash} from 'node:crypto';
import {redactExecutionOutput} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
export function createTeamWorktreeRead({authorize,inspectWorkspace,authorizePath,writer}={}){
 if([authorize,inspectWorkspace,authorizePath,writer?.withWriteLease,writer?.readFile].some(f=>typeof f!=='function'))throw Error('worktree_read_dependencies_required');
 return async function read(principal,{scope,path,expectedCommit,offset=0,limit=6000}={}){
  if(typeof path!=='string'||path.length>512||path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git')||/[\x00-\x1f]/.test(path)||!/^[a-f0-9]{40,64}$/.test(expectedCommit??'')||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>12000)throw Error('invalid_worktree_read_request');
  const lease=await authorize(principal,scope);
  return writer.withWriteLease(lease,async()=>{
   const current=await authorize(principal,scope),proof=await inspectWorkspace(current);
   if(proof?.verified!==true||proof.id!==current.workspaceId||proof.commit!==expectedCommit||await authorizePath(current,path)!==true)throw Error('worktree_read_denied');
   const raw=await writer.readFile(current,path);
   await authorize(principal,scope);
   const content=redactExecutionOutput(raw);
   return {path,commit:expectedCommit,source:'worktree',sourceDigest:content===raw?createHash('sha256').update(raw).digest('hex'):null,redacted:content!==raw,offset,content:content.slice(offset,offset+limit),nextOffset:offset+limit<content.length?offset+limit:null};
  });
 };
}
