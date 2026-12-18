export function createTeamGitTools({authorize,workspaces,git,committer}={}){
 if(typeof authorize!=='function'||!workspaces||!git||!committer)throw Error('git_tool_dependencies_required');
 return {
  async workspaceStatus(principal,{scope}){
   const lease=await authorize(principal,scope);
   const w=workspaces.assertOwner(lease.projectKey,lease.workspaceId,lease);
   const result=await git.changes(w);
   await authorize(principal,scope);
   return result;
  },
  async commit(principal,{scope,expectedCommit,paths,message}){
   const lease=await authorize(principal,scope);
   return committer.commit({scope:lease,expectedCommit,paths,message});
  }
 };
}
