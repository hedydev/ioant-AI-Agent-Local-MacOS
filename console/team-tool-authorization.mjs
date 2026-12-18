// The caller must derive principal from authenticated transport, never tool arguments.
export function createTeamToolAuthorization({members,dispatches,workspaces,verifyPrincipal}={}){
 if(!members||!dispatches||!workspaces||typeof verifyPrincipal!=='function')throw new Error('tool_authorization_dependencies_required');
 return async function authorize(principal,{projectKey,memberId,generation,dispatchId,workspaceId}={}){
  if(await verifyPrincipal(principal,{projectKey,memberId,generation})!==true)throw new Error('team_principal_unverified');
  const m=members.get(projectKey,memberId),d=dispatches.get(projectKey,dispatchId);
  if(!m||!d||m.state!=='working'||m.generation!==generation||m.dispatch_id!==dispatchId||d.member_id!==memberId||d.generation!==generation||d.task_id!==m.task_id||d.state!=='acknowledged')throw new Error('team_dispatch_not_authorized');
  const w=workspaces.assertOwner(projectKey,workspaceId,{memberId,generation,dispatchId});
  if(!w||w.task_id!==m.task_id)throw new Error('team_workspace_not_authorized');
  return {projectKey,memberId,generation,dispatchId,workspaceId,taskId:m.task_id,path:w.path};
 };
}
