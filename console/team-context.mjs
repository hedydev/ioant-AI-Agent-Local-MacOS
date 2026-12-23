import {taskMethod} from './team-role-methods.mjs';
import {createHash} from 'node:crypto';
import {redactExecutionOutput} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
// Context is informational, not authorization. Only trusted adapters may
// supply project records, workspace metadata and effective tool grants.
export function buildTeamContext({scope,task,member,workspace,standards=[],moduleDocs=[],sourcePaths=[],testCommands=[],toolGrants=[],handoff=null,roleProfile=null,projectType='development',roleSkills=[]}={}){
 if(!scope||!task||!member||!workspace||task.projectKey!==scope.projectKey||member.project_key!==scope.projectKey||workspace.projectKey!==scope.projectKey||task.id!==scope.taskId||member.id!==scope.memberId||member.generation!==scope.generation||member.task_id!==scope.taskId||workspace.dispatchId!==scope.dispatchId||workspace.verified!==true)throw new Error('context_identity_mismatch');
 const logical=workspace.kind==='logical';
 if(logical&&(workspace.taskId!==scope.taskId||workspace.memberId!==scope.memberId||workspace.generation!==scope.generation))throw Error('context_logical_identity_mismatch');
 if(logical&&(sourcePaths.length||testCommands.length))throw Error('logical_context_git_fields');
 if(!logical&&!/^[a-f0-9]{40,64}$/.test(workspace.commit??''))throw new Error('invalid_context_commit');
 const clean=(v,max)=>{if(typeof v!=='string')throw new Error('invalid_context_text');return redactExecutionOutput(v).slice(0,max);};
 const list=(v,max,fn)=>{if(!Array.isArray(v)||v.length>max)throw new Error('invalid_context_list');return v.map(fn);};
 const path=v=>{if(typeof v!=='string'||!v||v.length>512||v.startsWith('/')||v.includes('\\')||v.split('/').some(p=>!p||p==='.'||p==='..'||p==='.git')||/[\x00-\x1f]/.test(v))throw new Error('invalid_context_path');return v;};
 if(handoff&&(handoff.projectKey!==scope.projectKey||handoff.memberId!==scope.memberId||handoff.task?.id!==scope.taskId))throw new Error('context_handoff_mismatch');
 if(roleProfile&&(roleProfile.projectKey!==scope.projectKey||roleProfile.role!==member.role))throw Error('context_role_mismatch');
 if(!Array.isArray(roleSkills)||roleSkills.length!==(roleProfile?.skills?.length??0)||new Set(roleSkills.map(s=>s.id)).size!==roleSkills.length||roleSkills.some(s=>!roleProfile.skills.includes(s.id)||!/^[a-f0-9]{64}$/.test(s.digest??'')))throw Error('context_skills_mismatch');
 const data={schemaVersion:1,roleSkills:list(roleSkills,100,s=>({id:clean(s.id,128),version:clean(s.version,128),digest:s.digest,content:clean(s.content,32768)})),projectType:clean(projectType,64),roleProfile:roleProfile?{revision:roleProfile.revision,responsibilities:clean(roleProfile.responsibilities,16000),skills:list(roleProfile.skills,100,v=>clean(v,128)),requestedCapabilities:list(roleProfile.requestedCapabilities,100,v=>clean(v,128))}:null,projectKey:scope.projectKey,dispatchId:scope.dispatchId,memberId:scope.memberId,generation:scope.generation,role:member.role,
 task:{id:task.id,revision:task.revision,title:clean(task.title,300),requirements:clean(task.requirements,16000),acceptance:list(task.acceptance,30,v=>clean(v,2000))},
 workspace:logical?{kind:'logical',id:scope.dispatchId}:{id:clean(workspace.id,128),branch:clean(workspace.branch,256),commit:workspace.commit},
 standards:list(standards,30,v=>({path:path(v.path),content:clean(v.content,12000)})),
 moduleDocs:list(moduleDocs,30,v=>({path:path(v.path),content:clean(v.content,12000)})),
 sourcePaths:list(sourcePaths,200,path),
 testCommands:list(testCommands,30,v=>({id:clean(v.id,128),description:clean(v.description,1000)})),
 toolGrants:list(toolGrants,50,v=>({name:clean(v.name,128),scope:clean(v.scope,1000)})),
 handoff:handoff?{nextAction:clean(handoff.nextAction??'',2000),blockers:list(handoff.blockers??[],30,v=>clean(v,1000))}:null};
 const method=taskMethod(data.role,data.task,projectType);
 // Optional advice cannot displace a mandatory field or break a valid dispatch.
 let raw=JSON.stringify(data);
 if(method){
  const withMethod=JSON.stringify({...data,roleMethod:method});
  if(Buffer.byteLength(withMethod)<=262144){data.roleMethod=method;raw=withMethod;}
 }
 if(Buffer.byteLength(raw)>262144)throw new Error('context_too_large');
 return {data,digest:createHash('sha256').update(raw).digest('hex')};
}
