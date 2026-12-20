import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readdir,lstat,realpath} from 'node:fs/promises';
import {isAbsolute,join,dirname} from 'node:path';

const git=promisify(execFile);
const pathEntry=/^[a-z0-9][a-z0-9._-]{0,99}$/i;
const providerId=/^g-p-[a-f0-9]{32}$/;
const slug=/^[a-z][a-z0-9-]{1,63}$/;
const repoId=/^[a-z0-9_-]{1,39}\/[a-z0-9_.-]{1,100}$/i;

// Only show the repository identity, never filesystem paths or remote credentials.
export function parseProjectSetupRemote(value){
 if(typeof value!=='string')return null;
 const m=value.trim().match(/^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/github\.com\/)([a-z0-9_-]{1,39}\/[a-z0-9_.-]{1,100}?)(?:\.git)?\/?$/i);
 return m&&repoId.test(m[1])?m[1]:null;
}
export function validateProjectSetupInput(input){
 const {projectKey,label,repository,providerProjectId}=input??{};
 if(!slug.test(projectKey??'')||typeof label!=='string'||!label.trim()||label.trim().length>80||
    /[\p{Cc}\p{Cf}]/u.test(label)||!repoId.test(repository??'')||!providerId.test(providerProjectId??''))
  throw Error('invalid_new_team_project');
 return {projectKey,label:label.trim(),repository,providerProjectId};
}
export async function discoverTeamCheckoutOptions(root,{gitBinary='/usr/bin/git'}={}){
 if(!isAbsolute(root??''))throw Error('project_checkout_root_unavailable');
 const folder=await realpath(root);
 const entries=(await readdir(folder,{withFileTypes:true})).filter(e=>e.isDirectory()&&!e.isSymbolicLink()&&pathEntry.test(e.name)).slice(0,220);
 const repos=new Map();
 // Limit concurrent Git processes. Never run a project script or fetch a remote.
 for(let i=0;i<entries.length;i+=8)await Promise.all(entries.slice(i,i+8).map(async e=>{
  try{
   const dir=join(folder,e.name),checked=await realpath(dir),dotgit=await lstat(join(dir,'.git'));
   if(checked!==dir||dirname(checked)!==folder||dotgit.isSymbolicLink()||!dotgit.isDirectory())return;
   const {stdout}=await git(gitBinary,['-C',dir,'config','--local','--no-includes','--get','remote.origin.url'],
    {env:{PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0'},timeout:1800,maxBuffer:2048});
   const repository=parseProjectSetupRemote(stdout);
   if(repository)repos.set(repository.toLowerCase(),repository);
  }catch{}
 }));
 return [...repos.values()].sort((a,b)=>a.localeCompare(b)).map(repository=>({repository}));
}
export function createTeamProjectSetup({client,accountId,root,discoverRepositories=discoverTeamCheckoutOptions}){
 if(!client||!accountId||!isAbsolute(root??''))throw Error('project_setup_not_configured');
 async function options(){
  const [accounts,repositories]=await Promise.all([client.accounts(),discoverRepositories(root)]);
  if(!accounts.accounts?.some(a=>a.id===accountId&&a.profileId===accountId&&a.authorized===true&&a.state==='ready'))
   throw Error('project_setup_provider_not_ready');
  const result=await client.projects(accountId);
  if(!Array.isArray(result.projects))throw Error('project_setup_projects_unavailable');
  const chatProjects=new Map();
  for(const row of result.projects)if(providerId.test(row?.id??'')&&typeof row.name==='string'&&row.name.trim()&&row.name.length<=200)
   chatProjects.set(row.id,{id:row.id,name:row.name.trim()});
  return {repositories,chatProjects:[...chatProjects.values()]};
 }
 return Object.freeze({options,async verify(input){
  const v=validateProjectSetupInput(input),available=await options();
  const repo=available.repositories.find(r=>r.repository.toLowerCase()===v.repository.toLowerCase());
  const chat=available.chatProjects.find(r=>r.id===v.providerProjectId);
  if(!repo||!chat)throw Error('project_setup_selection_not_verified');
  return {...v,repository:repo.repository,providerProjectName:chat.name};
 }});
}
