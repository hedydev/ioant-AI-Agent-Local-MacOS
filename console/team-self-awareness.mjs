import {resolveRoleCapabilities} from './team-role-capabilities.mjs';
import {loadTeamRoleSkills} from './team-skill-loader.mjs';
export function createTeamSelfAwareness({members,profiles,skills,grants,tasks,projectTypes,resolveIdentity}={}){
 if(!members||!profiles||!skills||!grants||!tasks||!projectTypes||typeof resolveIdentity!=='function')throw Error('self_awareness_dependencies_required');
 async function current(principal){
  const i=await resolveIdentity(principal);
  if(i?.verified!==true)throw Error('employee_identity_unverified');
  const m=members.get(i.projectKey,i.memberId);
  if(m.generation!==i.generation||m.session_key!==i.sessionKey||!['idle','working'].includes(m.state))throw Error('employee_session_stale');
  return m;
 }
 return async function whoami(principal){
  const m=await current(principal),p=m.project_key;
  const profile=profiles.get(p,m.role);
  const roleSkills=profile?await loadTeamRoleSkills({profile,projectKey:p,role:m.role,resolveSkill:skills.resolve}):[];
  const latest=await current(principal);
  if(latest.generation!==m.generation||latest.id!==m.id||latest.role!==m.role||latest.task_id!==m.task_id||latest.dispatch_id!==m.dispatch_id||latest.state!==m.state||profiles.get(p,m.role)?.revision!==profile?.revision)throw Error('employee_context_changed');
  const task=m.task_id?tasks.get(p,m.task_id):null;
  const permissions=m.state==='working'&&task?resolveRoleCapabilities({profile,projectKey:p,role:m.role,...grants.resolve({projectKey:p,taskId:m.task_id,memberId:m.id,generation:m.generation})}):[];
  return {projectKey:p,projectType:projectTypes.typeOf(p),memberId:m.id,name:m.name,role:m.role,generation:m.generation,state:m.state,profileRevision:profile?.revision??0,profileConfigured:!!profile,responsibilities:profile?.responsibilities??'',requestedCapabilities:profile?.requestedCapabilities??[],permissions,skills:roleSkills,task:task?{id:task.id,title:task.title,requirements:task.requirements,acceptance:task.acceptance,state:task.state,revision:task.revision}:null};
 };
}
