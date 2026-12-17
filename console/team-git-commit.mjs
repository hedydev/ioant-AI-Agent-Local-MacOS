import {executionCommand,GIT_ARGS} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
// The lease adapter must serialize writes and verify effective authorization.
// Only explicit approved paths are staged; no implicit git add -A.
export function createTeamGitCommit({withWriteLease,inspectWorkspace,authorizePaths,run=executionCommand}={}){
 if([withWriteLease,inspectWorkspace,authorizePaths].some(f=>typeof f!=='function'))throw new Error('commit_dependencies_required');
 const sha=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
 const safePath=p=>typeof p==='string'&&p.length<=512&&!p.startsWith('/')&&!p.includes('\\')&&!/[\x00-\x1f]/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&x.toLowerCase()!=='.git');
 const cmd=async(cwd,args)=>{
  const r=await run('/usr/bin/git',[...GIT_ARGS,'--literal-pathspecs',...args],{cwd,timeout:120000});
  if(!r.ok||r.truncated||r.processGroupAbsent!==true)throw new Error('git_commit_execution_unverified');
  return r.stdout;
 };
 return {
  async commit({scope,expectedCommit,paths,message}){
   if(!sha(expectedCommit)||!Array.isArray(paths)||!paths.length||paths.length>200||!paths.every(safePath)||typeof message!=='string'||!message.trim()||message.length>2000||message.includes('\0'))throw new Error('invalid_commit_request');
   const files=[...new Set(paths)];
   return withWriteLease(scope,async()=>{
    const w=await inspectWorkspace(scope);
    if(w?.verified!==true||w.commit!==expectedCommit||typeof w.path!=='string'||!w.path.startsWith('/'))throw new Error('commit_workspace_unverified');
    if(await authorizePaths(scope,files)!==true)throw new Error('commit_paths_denied');
    if(await cmd(w.path,['diff','--cached','--name-only','-z']))throw new Error('existing_staged_changes');
    await cmd(w.path,['add','--',...files]);
    const staged=(await cmd(w.path,['diff','--cached','--name-only','--no-renames','-z'])).split('\0').filter(Boolean);
    if(!staged.length||staged.some(p=>!files.includes(p)))throw new Error('unexpected_staged_paths');
    await cmd(w.path,['-c','commit.gpgsign=false','commit','-m',message]);
    const next=await inspectWorkspace(scope);
    if(next?.verified!==true||!sha(next.commit)||next.commit===expectedCommit)throw new Error('commit_result_unverified');
    if((await cmd(w.path,['rev-parse','HEAD^'])).trim()!==expectedCommit)throw new Error('commit_parent_mismatch');
    return {commit:next.commit,parent:expectedCommit,paths:staged};
   });
  }
 };
}
