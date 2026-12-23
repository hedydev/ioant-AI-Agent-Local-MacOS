import {employeeRoleOperatingGuide} from './team-role-operating-guide.mjs';
import {employeeDevelopmentPolicy} from './team-development-policy.mjs';
import {createHash} from 'node:crypto';
import {redactExecutionOutput} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
export function createTeamOnboarding({whoami,organization,resolveProjectBrief}={}){
 if(typeof whoami!=='function'||!organization)throw Error('onboarding_dependencies_required');
 return async function onboarding(principal){
  const info=await whoami(principal);
  const brief=typeof resolveProjectBrief==='function'?await resolveProjectBrief(info.projectKey):'';
  if(typeof brief!=='string'||Buffer.byteLength(brief)>65536)throw Error('onboarding_brief_invalid');
  const latest=await whoami(principal);
  if(JSON.stringify(info)!==JSON.stringify(latest))throw Error('onboarding_context_changed');
  const data={schemaVersion:3,developmentPolicy:employeeDevelopmentPolicy(),roleGuide:employeeRoleOperatingGuide(latest.role),employee:latest,projectBrief:redactExecutionOutput(brief),relationships:organization.relationships(info.projectKey,info.memberId),operatingRules:['One assigned task at a time. Use verified transport and actual session grants only. Roles grant nothing.','Use employee messages for questions and escalation. Document handoffs. Require evidence for test and deploy claims.']};
  const encoded=JSON.stringify(data);
  if(Buffer.byteLength(encoded)>262144)throw Error('onboarding_context_too_large');
  return {...data,digest:createHash('sha256').update(encoded).digest('hex')};
 };
}
