import {createHash} from 'node:crypto';
import {redactExecutionOutput} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
// resolveSkill is a trusted registry adapter, never a worker-provided path.
export async function loadTeamRoleSkills({profile,projectKey,role,resolveSkill}={}){
 if(!profile||profile.projectKey!==projectKey||profile.role!==role||typeof resolveSkill!=='function'||!Array.isArray(profile.skills)||profile.skills.length>100)throw Error('skill_profile_invalid');
 const skills=[];let bytes=0;
 for(const id of [...new Set(profile.skills)]){
  if(typeof id!=='string'||!/^[a-zA-Z0-9_.:-]{1,128}$/.test(id))throw Error('invalid_skill_id');
  const record=await resolveSkill({projectKey,role,id});
  if(!record||record.id!==id||record.approved!==true||record.projectKey!==projectKey||typeof record.version!=='string'||!record.version||record.version.length>128||typeof record.content!=='string'||Buffer.byteLength(record.content)>32768)throw Error('skill_unverified');
  const digest=createHash('sha256').update(record.content).digest('hex');
  if(digest!==record.digest)throw Error('skill_digest_mismatch');
  const content=redactExecutionOutput(record.content);
  bytes+=Buffer.byteLength(content);
  if(bytes>131072)throw Error('skills_context_too_large');
  skills.push({id,version:record.version,digest,content});
 }
 return skills;
}
