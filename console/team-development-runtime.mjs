import {createTeamShellService} from './team-shell-service.mjs';
import {createTeamToolAuthorization} from './team-tool-authorization.mjs';
import {createTeamSourceTools} from './team-source-tools.mjs';
import {createTeamSourceList} from './team-source-list.mjs';
import {createTeamWorktreeRead} from './team-worktree-read.mjs';
import {createTeamSourcePatch} from './team-source-patch.mjs';
import {createTeamToolRouter} from './team-tool-router.mjs';
import {createTeamDevelopmentTools} from '../integrations/chatgpt-openclaw/team-development-tools.mjs';
export function createTeamDevelopmentRuntime({members,dispatches,workspaces,git,verifyPrincipal,resolvePrincipal,authorizePath,writer=null,committer=null,shellConfig=null,authorizeCapability=null,onLocalTool}={}){
 if(typeof authorizeCapability!=='function')throw Error('development_capability_policy_required');
 if(!git||typeof authorizePath!=='function'||typeof resolvePrincipal!=='function')throw Error('development_runtime_dependencies_required');
 const authorize=createTeamToolAuthorization({members,dispatches,workspaces,verifyPrincipal});
 const record=lease=>workspaces.assertOwner(lease.projectKey,lease.workspaceId,lease);
 const inspectWorkspace=lease=>git.inspect(record(lease));
 const deps={authorize,inspectWorkspace,authorizePath};
 const source=createTeamSourceTools(deps),list=createTeamSourceList(deps);
 if(writer)source.read=createTeamWorktreeRead({...deps,writer});
 const patch=writer?createTeamSourcePatch({...deps,withWriteLease:writer.withWriteLease,readFile:writer.readFile,compareAndWrite:writer.compareAndWrite}):null;
 const workspaceStatus=async(principal,{scope})=>{
  const lease=await authorize(principal,scope);
  const result=await git.changes(record(lease));
  await authorize(principal,scope);
  return result;
 };
 const commit=committer?async(principal,{scope,expectedCommit,paths,message})=>committer.commit({scope:await authorize(principal,scope),expectedCommit,paths,message}):null;
 const shell=shellConfig?createTeamShellService({...shellConfig,authorize,authorizeCapability,onLocalTool}):null;
 const router=createTeamToolRouter({list,source,patch,authorize,workspaceStatus,commit,shell,authorizeCapability});
 return createTeamDevelopmentTools({router,resolvePrincipal});
}
