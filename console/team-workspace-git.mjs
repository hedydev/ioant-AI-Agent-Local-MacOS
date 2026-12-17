import {realpath,lstat,mkdir} from 'node:fs/promises';
import {join,dirname,isAbsolute} from 'node:path';
import {executionCommand} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
const git='/usr/bin/git';
const absent=async p=>{try{await lstat(p);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}};
export function createWorkspaceGit({workspaceRoot,resolveRepository,run=executionCommand}={}){
 if(!isAbsolute(workspaceRoot??'')||typeof resolveRepository!=='function')throw new Error('invalid_workspace_adapter');
 const command=async(cwd,args)=>{
  const r=await run(git,args,{cwd,timeout:120000});
  if(!r.ok||r.processGroupAbsent!==true)throw new Error('workspace_git_unverified');
  return r.stdout.trim();
 };
 const scope=async record=>{
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(record.project_key??'')||!/^[a-f0-9-]{36}$/.test(record.id??'')||record.branch!=='oc/task/'+record.id||!/^[a-f0-9]{40,64}$/.test(record.base_commit??''))throw new Error('invalid_workspace_record');
  const root=await realpath(workspaceRoot);
  const path=join(root,record.project_key,record.id);
  if(record.path!==path)throw new Error('workspace_path_mismatch');
  const repo=await realpath(await resolveRepository(record.project_key));
  if(await command(repo,['rev-parse','--show-toplevel'])!==repo)throw new Error('repository_root_mismatch');
  const common=await realpath(await command(repo,['rev-parse','--path-format=absolute','--git-common-dir']));
  return {root,path,repo,common};
 };
 const verify=async(record,s)=>{
  if(await realpath(s.path)!==s.path)throw new Error('workspace_path_mismatch');
  if(await command(s.path,['rev-parse','--show-toplevel'])!==s.path)throw new Error('workspace_root_mismatch');
  if(await realpath(await command(s.path,['rev-parse','--path-format=absolute','--git-common-dir']))!==s.common)throw new Error('workspace_repository_mismatch');
  if(await command(s.path,['symbolic-ref','HEAD'])!=='refs/heads/'+record.branch)throw new Error('workspace_branch_mismatch');
  const commit=await command(s.path,['rev-parse','HEAD']);
  await command(s.path,['merge-base','--is-ancestor',record.base_commit,commit]);
  return {id:record.id,projectKey:record.project_key,dispatchId:record.dispatch_id,branch:record.branch,commit,verified:true};
 };
 return {
  async create(record){
   if(record.state!=='creating')throw new Error('workspace_not_creating');
   const s=await scope(record);
   await mkdir(dirname(s.path),{recursive:true,mode:0o700});
   if(await realpath(dirname(s.path))!==dirname(s.path)||!await absent(s.path))throw new Error('workspace_path_occupied');
   if(await command(s.repo,['rev-parse','--verify',record.base_commit+'^{commit}'])!==record.base_commit)throw new Error('workspace_base_mismatch');
   await command(s.repo,['-c','core.hooksPath=/dev/null','worktree','add','-b',record.branch,s.path,record.base_commit]);
   const result=await verify(record,s);
   if(result.commit!==record.base_commit)throw new Error('workspace_initial_commit_mismatch');
   return result;
  },
  async inspect(record){return verify(record,await scope(record));}
 };
}
