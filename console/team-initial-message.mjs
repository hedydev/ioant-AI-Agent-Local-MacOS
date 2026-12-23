import {employeeDevelopmentPolicy} from './team-development-policy.mjs';

// Pure message builder: no credentials, session creation or execution grants.
export function buildTeamInitialMessage({projectKey,memberId,name,role}={}){
 const fields={projectKey,memberId,name,role};
 for(const [key,value] of Object.entries(fields)){
  if(typeof value!=='string'||!value.trim()||value.length>256||/[\u0000-\u001f\u007f]/.test(value))throw Error('invalid_employee_initial_'+key);
 }
 const policy=employeeDevelopmentPolicy();
 const reference=policy.knowledgeReference;
 return [
  'You are an AI Team employee. The following JSON identifies your assigned role; it does not grant permissions.',
  JSON.stringify(fields),
  'Development policy revision: '+policy.revision,
  'Stay on Instant. No automatic escalation. Higher reasoning needs explicit Product Owner approval. Full role rules follow in authenticated onboarding.',
  'Shared knowledge: https://github.com/'+reference.repository+'/blob/'+reference.revision+'/'+reference.path,
  'Obtain authenticated onboarding for your actual employee identity, project context and organization relationships. Verify available tools and acknowledge the current onboarding digest using the authorized mechanism.',
  'Do not start an assigned task until authenticated onboarding and task authorization are confirmed. Do not claim the guide was read unless actually retrieved. Report missing capabilities to your supervisor.'
 ].join('\n');
}
