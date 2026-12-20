import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readdir,lstat,realpath,mkdir,rmdir} from 'node:fs/promises';
import {isAbsolute,join,dirname} from 'node:path';
const git=promisify(execFile);
export const validTeamCheckoutId=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(value);
export function parseProjectSetupRemote(value){
 if(typeof value!=='string')return null;
 const m=value.trim().match(/^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/github\.com\/)([a-z0-9_-]{1,39}\/[a-z0-9_.-]{1,100}?)(?:\.git)?\/?$/i);
 return m?.[1]??null;
}
const env={PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0'};
export async function createTeamLocalGit(root,{gitBinary='/usr/bin/git'}={}){
 if(!isAbsolute(root??''))throw Error('project_checkout_root_unavailable');
 const base=await realpath(root);
 const verifiedDir=async id=>{
  if(!validTeamCheckoutId(id))return null;
  try{
   const dir=join(base,id),checked=await realpath(dir),d=await lstat(dir),dotgit=await lstat(join(dir,'.git'));
   return d.isDirectory()&&!d.isSymbolicLink()&&checked===dir&&dirname(checked)===base&&dotgit.isDirectory()&&!dotgit.isSymbolicLink()?dir:null;
  }catch{return null;}
 };
 async function read(dir,args){
  try{const {stdout}=await git(gitBinary,['-C',dir,...args],{env,timeout:1600,maxBuffer:4096});return stdout.trim();}
  catch{return null;}
 }
 async function inspect(id){
  const workingDirectory=await verifiedDir(id);
  if(!workingDirectory)return null;
  const top=await read(workingDirectory,['rev-parse','--show-toplevel']);
  if(top!==workingDirectory)return null;
  const [origin,rawBranch,head]=await Promise.all([
   read(workingDirectory,['config','--local','--no-includes','--get','remote.origin.url']),
   read(workingDirectory,['symbolic-ref','--quiet','--short','HEAD']),
   read(workingDirectory,['rev-parse','--verify','HEAD']),
  ]);
  const branch=rawBranch&&rawBranch.length<=200&&!/[\p{Cc}\p{Cf}]/u.test(rawBranch)?rawBranch:null;
  return {checkoutId:id,workingDirectory,branch,commit:/^[a-f0-9]{40,64}$/.test(head??'')?head:null,
   detached:!!head&&!branch,repository:parseProjectSetupRemote(origin),hasRemote:!!origin};
 }
 async function list(){
  const entries=(await readdir(base,{withFileTypes:true})).filter(e=>e.isDirectory()&&!e.isSymbolicLink()&&validTeamCheckoutId(e.name))
   .sort((a,b)=>a.name.localeCompare(b.name)).slice(0,220);
  const found=[];
  for(let i=0;i<entries.length;i+=8){
   const batch=await Promise.all(entries.slice(i,i+8).map(e=>inspect(e.name)));
   found.push(...batch.filter(Boolean));
  }
  return found;
 }
 async function initialize(id){
  if(!validTeamCheckoutId(id))throw Error('invalid_new_team_project');
  const dir=join(base,id);
  if(dirname(dir)!==base)throw Error('invalid_new_team_project');
  try{await mkdir(dir,{mode:0o700});}
  catch(e){if(e?.code==='EEXIST')throw Error('team_checkout_directory_exists');throw Error('team_checkout_directory_unavailable');}
  try{await git(gitBinary,['-c','init.defaultBranch=main','init','--quiet','--template=',dir],{env,timeout:5000,maxBuffer:4096});}
  catch{try{await rmdir(dir);}catch{}throw Error('team_checkout_git_init_failed');}
  const created=await inspect(id);
  if(!created||created.branch!=='main'||created.hasRemote||created.commit)throw Error('team_checkout_git_init_unverified');
  return created;
 }
 return Object.freeze({root:base,inspect,list,initialize});
}
