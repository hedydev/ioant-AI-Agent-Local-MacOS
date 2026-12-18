import {resolveRoleCapabilities} from './team-role-capabilities.mjs';
const mapping=Object.freeze({source_list:'source.read',source_read:'source.read',source_search:'source.read',source_patch:'source.write',workspace_status:'workspace.read',git_commit:'git.commit',shell_submit:'shell.execute',shell_result:'shell.result',shell_cancel:'shell.cancel'});
export function createTeamCapabilityPolicy({members,profiles,resolveGrants}={}){
 if(!members||!profiles||typeof resolveGrants!=='function')throw Error('capability_policy_dependencies_required');
 return async(principal,lease,tool)=>{
  if(!Object.hasOwn(mapping,tool)||!lease)return false;
  const member=members.get(lease.projectKey,lease.memberId);
  if(!member||member.generation!==lease.generation||member.dispatch_id!==lease.dispatchId||member.task_id!==lease.taskId||member.state!=='working')return false;
  const profile=profiles.get(lease.projectKey,member.role);
  const grants=await resolveGrants(principal,lease);
  const current=members.get(lease.projectKey,lease.memberId);
  if(!current||current.generation!==member.generation||current.dispatch_id!==member.dispatch_id||current.task_id!==member.task_id||current.state!=='working'||current.role!==member.role)return false;
  if(!profile||profiles.get(lease.projectKey,member.role)?.revision!==profile.revision)return false;
  return resolveRoleCapabilities({profile,projectKey:lease.projectKey,role:member.role,projectAllowed:grants?.projectAllowed,taskAllowed:grants?.taskAllowed,sessionAllowed:grants?.sessionAllowed}).includes(mapping[tool]);
 };
}
