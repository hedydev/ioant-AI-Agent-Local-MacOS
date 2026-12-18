import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {openTeamWorkspaces} from '../console/team-workspaces.mjs';
import {createWorkspaceGit} from '../console/team-workspace-git.mjs';
import {createTeamWorkspaceLease} from '../console/team-workspace-lease.mjs';
test('real Git worktree lease preserves original checkout and rejects revoked member',async()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'team-worktree-')));
 const repo=join(root,'repo'),workspaceRoot=join(root,'workspaces');
 mkdirSync(repo);mkdirSync(workspaceRoot);
 const cmd=(...args)=>execFileSync('/usr/bin/git',args,{cwd:repo,encoding:'utf8'}).trim();
 const workspaces=openTeamWorkspaces(':memory:',{workspaceRoot});
 try{
  cmd('init','-b','main');cmd('config','user.name','Fixture');cmd('config','user.email','fixture@example.invalid');
  writeFileSync(join(repo,'fixture.txt'),'original');cmd('add','fixture.txt');cmd('commit','-m','fixture');
  const base=cmd('rev-parse','HEAD');
  let authorized=true;
  const git=createWorkspaceGit({workspaceRoot,resolveRepository:async()=>repo});
  const lease=createTeamWorkspaceLease({workspaces,git,resolveBase:async()=>base,verifyMember:async()=>authorized});
  const scope={projectKey:'fixture',taskId:'task',dispatchId:'dispatch',memberId:'dev',generation:1};
  const first=await lease.acquire(scope);
  assert.equal(first.commit,base);
  assert.equal(await lease.verify(scope,first),true);
  assert.deepEqual(await lease.acquire(scope),first);
  writeFileSync(join(first.path,'fixture.txt'),'changed');
  assert.equal(cmd('status','--porcelain'),'');
  assert.equal(cmd('branch','--show-current'),'main');
  authorized=false;
  await assert.rejects(lease.verify(scope,first),/workspace_member_unverified/);
 }finally{workspaces.close();rmSync(root,{recursive:true,force:true});}
});
