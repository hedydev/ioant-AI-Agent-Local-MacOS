import {executionCommand,GIT_ARGS} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
export function createTeamSourceList({authorize,inspectWorkspace,authorizePath,run=executionCommand}={}){
 if([authorize,inspectWorkspace,authorizePath].some(f=>typeof f!=='function'))throw Error('source_list_dependencies_required');
 return async function list(principal,{scope,expectedCommit,offset=0,limit=100}={}){
  if(!/^[a-f0-9]{40,64}$/.test(expectedCommit??'')||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>200)throw Error('invalid_source_list_request');
  const lease=await authorize(principal,scope),proof=await inspectWorkspace(lease);
  if(proof?.verified!==true||proof.id!==lease.workspaceId||proof.commit!==expectedCommit)throw Error('source_access_denied');
  const r=await run('/usr/bin/git',[...GIT_ARGS,'ls-tree','-r','-z',expectedCommit],{cwd:lease.path,limit:4194304,timeout:15000});
  if(!r.ok||r.truncated||r.processGroupAbsent!==true)throw Error('source_list_failed');
  const paths=[];
  for(const entry of r.stdout.split('\0')){
   const m=/^100(?:644|755) blob [a-f0-9]+\t([^\x00-\x1f]+)$/.exec(entry);
   if(m&&await authorizePath(lease,m[1])===true)paths.push(m[1]);
  }
  await authorize(principal,scope);
  return {commit:expectedCommit,paths:paths.slice(offset,offset+limit),nextOffset:offset+limit<paths.length?offset+limit:null};
 };
}
