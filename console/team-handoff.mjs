import {createHash} from 'node:crypto';
import {redactExecutionOutput} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';

// Internal builder: inputs are verified project/task/worktree records.
// No arbitrary environment dumps, credentials, or raw execution logs.
export function buildTeamHandoff({member,task,workspace,standards=[],tests=[],blockers=[],nextAction='',leadPlan=[]}={}){
 if(!member||typeof member.id!=='string'||typeof member.project_key!=='string'||!Number.isSafeInteger(member.generation))throw new Error('invalid_member');
 if(member.task_id!=null&&(!task||task.id!==member.task_id||task.projectKey!==member.project_key))throw new Error('handoff_task_mismatch');
 if(task&&task.projectKey!==member.project_key)throw new Error('handoff_project_mismatch');
 if(workspace&&workspace.projectKey!==member.project_key)throw new Error('handoff_project_mismatch');
 const clean=(v,n=2000)=>redactExecutionOutput(typeof v==='string'?v:'').slice(0,n);
 const array=(v,n,fn)=>{if(!Array.isArray(v)||v.length>n)throw new Error('invalid_handoff_collection');return v.map(fn);};
 const commit=v=>{if(typeof v!=='string'||!/^[a-f0-9]{40,64}$/.test(v))throw new Error('invalid_handoff_commit');return v;};
 const data={
  schemaVersion:1,projectKey:member.project_key,memberId:member.id,role:member.role,generation:member.generation,
  task:task?{id:task.id,title:clean(task.title,300),requirements:clean(task.requirements,8000),acceptance:array(task.acceptance??[],30,v=>clean(v,1000))}:null,
  workspace:workspace?{id:clean(workspace.id,128),branch:clean(workspace.branch,256),commit:commit(workspace.commit),changedPaths:array(workspace.changedPaths??[],200,v=>clean(v,512)),verified:workspace.verified===true}:null,
  standards:array(standards,30,v=>clean(v,2000)),
  tests:array(tests,50,v=>({id:clean(v.id,128),status:clean(v.status,64),summary:clean(v.summary,1000)})),
  blockers:array(blockers,30,v=>clean(v,1000)),nextAction:clean(nextAction,2000),
  leadPlan:member.role==='lead'?array(leadPlan,100,v=>({id:clean(v.id,128),state:clean(v.state,64),summary:clean(v.summary,1000),dependencies:array(v.dependencies??[],30,d=>clean(d,128))})):[]
 };
 const serialized=JSON.stringify(data);
 if(Buffer.byteLength(serialized)>262144)throw new Error('handoff_too_large');
 return {data,digest:createHash('sha256').update(serialized).digest('hex')};
}
