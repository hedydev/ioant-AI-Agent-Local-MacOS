import {createHash} from 'node:crypto';
import {executionCommand,GIT_ARGS} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
import {planKey} from './team-plan-tree.mjs';

export function teamPhaseBranchName(projectKey,{id,requestRevision,version,phaseId}){
 if(![projectKey,id,phaseId].every(planKey)||![requestRevision,version].every(n=>Number.isSafeInteger(n)&&n>0))
  throw Error('invalid_phase_branch');
 const key=createHash('sha256').update(JSON.stringify([projectKey,id,requestRevision,version,phaseId])).digest('hex').slice(0,32);
 return 'oc/phase/'+key;
}

export function createTeamPhaseBranch({targets,run=executionCommand}){
 if(typeof targets?.inspect!=='function'||typeof run!=='function')throw Error('phase_branch_adapter_required');
 return async function prepare(projectKey,args,{authorize}){
  const branch=teamPhaseBranchName(projectKey,args),ref='refs/heads/'+branch;
  if(typeof authorize!=='function')throw Error('invalid_phase_branch');
  if(await authorize()!==true)throw Error('phase_branch_denied');
  const target=await targets.inspect(projectKey);
  if(target?.verified!==true||target.projectKey!==projectKey||!/^([a-f0-9]{40})$/.test(target.baseCommit??''))
   throw Error('phase_branch_target_unverified');
  const command=async argv=>{
   const r=await run('/usr/bin/git',[...GIT_ARGS,...argv],{cwd:target.path,timeout:12000,limit:4096});
   if(r.processGroupAbsent!==true||r.truncated===true||r.timedOut===true)throw Error('phase_branch_git_unverified');
   return r;
  };
  const lookup=async()=>{
   const r=await command(['for-each-ref','--format=%(refname) %(objectname)',ref]);
   if(!r.ok)throw Error('phase_branch_git_unverified');
   const line=r.stdout.trim();
   if(!line)return null;
   const parts=line.split(' ');
   if(parts.length!==2||parts[0]!==ref||!/^[a-f0-9]{40}$/.test(parts[1]))throw Error('phase_branch_ref_conflict');
   return parts[1];
  };
  if(await authorize()!==true)throw Error('phase_branch_denied');
  const previous=await lookup();
  if(previous===target.baseCommit)return {branch,baseCommit:target.baseCommit,replayed:true};
  if(previous!==null)throw Error('phase_branch_already_changed');
  if(await authorize()!==true)throw Error('phase_branch_denied');
  const r=await command(['update-ref',ref,target.baseCommit,'0'.repeat(40)]);
  const observed=await lookup();
  if(observed!==target.baseCommit)throw Error('phase_branch_creation_unverified');
  return {branch,baseCommit:observed,replayed:!r.ok};
 };
}
