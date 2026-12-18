import {executionCommand,GIT_ARGS} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
import {createHash} from 'node:crypto';
import {realpath} from 'node:fs/promises';
import {redactExecutionOutput} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
export function createTeamSourceTools({authorize,inspectWorkspace,authorizePath,run=executionCommand}={}){
 if([authorize,inspectWorkspace,authorizePath].some(f=>typeof f!=='function'))throw Error('source_dependencies_required');
 return {async search(principal,{scope,query,expectedCommit,paths,limit=50}={}){
  if(typeof query!=='string'||!query.trim()||query.length>256||/[\x00-\x1f]/.test(query)||!/^[a-f0-9]{40,64}$/.test(expectedCommit??'')||!Array.isArray(paths)||!paths.length||paths.length>100||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid_search_request');
  const lease=await authorize(principal,scope),proof=await inspectWorkspace(lease);
  if(proof?.verified!==true||proof.commit!==expectedCommit||proof.id!==lease.workspaceId)throw Error('source_access_denied');
  for(const p of paths){if(typeof p!=='string'||p.length>512||p.startsWith('/')||p.includes('\\')||p.split('/').some(x=>!x||x==='.'||x==='..'||x.toLowerCase()==='.git')||/[\x00-\x1f]/.test(p)||await authorizePath(lease,p)!==true)throw Error('source_access_denied');}
  const result=await run('/usr/bin/git',[...GIT_ARGS,'--literal-pathspecs','grep','-I','-n','-F','-e',query,expectedCommit,'--',...paths],{cwd:await realpath(lease.path),limit:262144,timeout:15000});
  if((!result.ok&&result.exitCode!==1)||result.truncated||result.processGroupAbsent!==true)throw Error('source_search_failed');
  await authorize(principal,scope);
  const lines=redactExecutionOutput(result.stdout).split('\n').filter(Boolean);
  return {commit:expectedCommit,matches:lines.slice(0,limit),hasMore:lines.length>limit};
 },async read(principal,{scope,path,expectedCommit,offset=0,limit=6000}={}){
  if(typeof path!=='string'||path.length>512||path.startsWith('/')||path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git')||/[\x00-\x1f]/.test(path)||!/^[a-f0-9]{40,64}$/.test(expectedCommit??'')||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>12000)throw Error('invalid_source_request');
  const lease=await authorize(principal,scope);
  const proof=await inspectWorkspace(lease);
  if(proof?.verified!==true||proof.commit!==expectedCommit||proof.id!==lease.workspaceId||await authorizePath(lease,path)!==true)throw Error('source_access_denied');
  const cwd=await realpath(lease.path);
  const result=await run('/usr/bin/git',[...GIT_ARGS,'cat-file','blob',expectedCommit+':'+path],{cwd,limit:262144,timeout:15000});
  if(!result.ok||result.truncated||result.processGroupAbsent!==true||result.stdout.includes('\0'))throw Error('source_read_failed');
  await authorize(principal,scope);
  const source=redactExecutionOutput(result.stdout);
  return {path,commit:expectedCommit,sourceDigest:source===result.stdout?createHash('sha256').update(result.stdout).digest('hex'):null,redacted:source!==result.stdout,offset,content:source.slice(offset,offset+limit),nextOffset:offset+limit<source.length?offset+limit:null};
 }};
}
