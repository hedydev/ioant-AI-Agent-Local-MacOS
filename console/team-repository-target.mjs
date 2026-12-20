import {realpath} from 'node:fs/promises';
import {isAbsolute,relative,sep} from 'node:path';
import {executionCommand,GIT_ARGS} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';

const projectKey=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
const commit=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
function repositoryName(url){
 if(typeof url!=='string')return null;
 const m=url.match(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+?)(?:\.git)?$/);
 return m?.[1].toLowerCase()??null;
}

export function createTeamRepositoryTargets({root,targets,run=executionCommand}){
 if(!isAbsolute(root??'')||!Array.isArray(targets)||typeof run!=='function')throw Error('invalid_repository_targets');
 const candidates=new Map();
 for(const t of targets){
  if(!projectKey(t?.projectKey)||candidates.has(t.projectKey)||!isAbsolute(t.path??'')||
     !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(t.repository??'')||!commit(t.baseCommit)||
     !/^[a-zA-Z0-9_-]+(?:[/.][a-zA-Z0-9_-]+)*$/.test(t.branch??''))throw Error('invalid_repository_target');
  candidates.set(t.projectKey,Object.freeze({...t}));
 }
 const command=async(cwd,args)=>{
  const r=await run('/usr/bin/git',[...GIT_ARGS,...args],{cwd,timeout:12000,limit:8192});
  if(!r.ok||r.processGroupAbsent!==true||r.truncated===true)throw Error('repository_target_unverified');
  return r.stdout.trim();
 };
 async function inspect(p){
  const t=candidates.get(p);
  if(!t)throw Error('repository_target_not_configured');
  const [base,path]=await Promise.all([realpath(root),realpath(t.path)]);
  const rel=relative(base,path);
  if(!rel||isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep)||path!==t.path)
   throw Error('repository_target_outside_scope');
  if(await command(path,['rev-parse','--show-toplevel'])!==path)throw Error('repository_root_mismatch');
  const origin=await command(path,['config','--local','--get-all','remote.origin.url']);
  const effective=await command(path,['remote','get-url','--all','origin']);
  if(repositoryName(origin)!==t.repository.toLowerCase()||repositoryName(effective)!==t.repository.toLowerCase())
   throw Error('repository_origin_mismatch');
  if(await command(path,['symbolic-ref','--quiet','HEAD'])!=='refs/heads/'+t.branch)throw Error('repository_branch_mismatch');
  if(await command(path,['rev-parse','--verify','HEAD^{commit}'])!==t.baseCommit)
   throw Error('repository_base_mismatch');
  if(await command(path,['status','--porcelain=v1','--untracked-files=normal']))throw Error('repository_target_dirty');
  return {projectKey:p,path,repository:t.repository,branch:t.branch,baseCommit:t.baseCommit,verified:true};
 }
 return {
  inspect,
  async resolveRepository(p){return (await inspect(p)).path;},
  async resolveBase(s){return (await inspect(s?.projectKey)).baseCommit;}
 };
}
