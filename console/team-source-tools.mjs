import {executionCommand,GIT_ARGS} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
import {realpath} from 'node:fs/promises';
import {redactExecutionOutput} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
export function createTeamSourceTools({authorize,inspectWorkspace,authorizePath,run=executionCommand}={}){
 if([authorize,inspectWorkspace,authorizePath].some(f=>typeof f!=='function'))throw Error('source_dependencies_required');
 return {async read(principal,{scope,path,expectedCommit,offset=0,limit=6000}={}){
  if(typeof path!=='string'||path.length>512||path.startsWith('/')||path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git')||/[\x00-\x1f]/.test(path)||!/^[a-f0-9]{40,64}$/.test(expectedCommit??'')||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>12000)throw Error('invalid_source_request');
  const lease=await authorize(principal,scope);
  const proof=await inspectWorkspace(lease);
  if(proof?.verified!==true||proof.commit!==expectedCommit||proof.id!==lease.workspaceId||await authorizePath(lease,path)!==true)throw Error('source_access_denied');
  const cwd=await realpath(lease.path);
  const result=await run('/usr/bin/git',[...GIT_ARGS,'cat-file','blob',expectedCommit+':'+path],{cwd,limit:262144,timeout:15000});
  if(!result.ok||result.truncated||result.processGroupAbsent!==true||result.stdout.includes('\0'))throw Error('source_read_failed');
  await authorize(principal,scope);
  const source=redactExecutionOutput(result.stdout);
  return {path,commit:expectedCommit,offset,content:source.slice(offset,offset+limit),nextOffset:offset+limit<source.length?offset+limit:null};
 }};
}
