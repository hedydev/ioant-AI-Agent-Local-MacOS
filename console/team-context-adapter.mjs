import {buildTeamContext} from './team-context.mjs';
export function createTeamContextAdapter({resolveContextInputs}={}){
 if(typeof resolveContextInputs!=='function')throw Error('context_inputs_required');
 return async(scope,leases,stores,organization={} )=>{
  const task=stores.tasks.get(scope.projectKey,scope.taskId),member=stores.members.get(scope.projectKey,scope.memberId);
  const inputs=await resolveContextInputs(scope,leases,stores);
  if(!inputs||typeof inputs!=='object')throw Error('context_inputs_unverified');
  return buildTeamContext({...inputs,scope,task,member,workspace:inputs.workspace,projectType:organization.projectType,roleProfile:organization.roleProfile,roleSkills:organization.roleSkills});
 };
}
