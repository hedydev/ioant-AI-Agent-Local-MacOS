import {createTeamWorkspaceGuard} from './team-workspace-guard.mjs';
import {createTeamWorktreeFiles} from './team-worktree-files.mjs';
export function createTeamGuardedWriter({store,owner,verifyExclusion}={}){
 const guard=createTeamWorkspaceGuard({store,owner,verifyExclusion});
 const files=createTeamWorktreeFiles({assertExclusive:guard.assertExclusive});
 return {withWriteLease:guard.withWriteLease,readFile:files.readFile,compareAndWrite:files.compareAndWrite,assertExclusive:guard.assertExclusive};
}
