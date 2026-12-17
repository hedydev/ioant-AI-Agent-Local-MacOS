import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as sleep} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import {readRepositoryTaskGrants} from '../integrations/chatgpt-openclaw/repository-task-policy.mjs'
import {existingRepositoryBinding} from '../integrations/chatgpt-openclaw/workspace-connect.mjs'
import {projectExecution} from '../integrations/chatgpt-openclaw/project-execution.mjs'
import {finalExecution} from '../integrations/chatgpt-openclaw/project-execution-store.mjs'
import {taskFilePath,parseRepositoryTask} from '../integrations/chatgpt-openclaw/repository-task.mjs'

const exec=promisify(execFile)
export function catalog(){
 return Object.entries(readRepositoryTaskGrants().projects)
 .filter(([key,g])=>!/(alice|minecraft)/i.test(key+g.repository))
 .map(([key,g])=>({...g,key,slug:g.repository.replace(/^github\.com\//,'').replace(/\.git$/,'')}))
}
export function linked(text,entries=catalog()){
 const match=text.match(/(?:https:\/\/github\.com\/|git@github\.com:|github\.com\/)([\w.-]+\/[\w.-]+)/i)
 if(!match)return null
 const repo=entries.find(x=>x.slug.toLowerCase()===match[1].replace(/\.git$/i,'').toLowerCase())
 if(!repo)throw Error('not_enrolled')
 return repo
}
async function git(g,...args){
 return (await exec('/usr/bin/git',['-c','core.fsmonitor=false','--no-optional-locks',...args],{cwd:g.repo,timeout:12000,maxBuffer:2000000})).stdout.trim()
}
export async function tasks(g){
 const head=await git(g,'rev-parse','HEAD')
 const files=(await git(g,'ls-tree','-r','--name-only',head,'--','.openclaw/tasks')).split('\n').filter(taskFilePath)
 return {head,names:files.map(f=>f.slice(16,-5))}
}
export async function plan(g,name){
 const {head,names}=await tasks(g)
 if(name==='@sync')return {name,head,steps:['origin/'+g.branch+' → HEAD']}
 if(!names.includes(name))throw Error('unknown_task')
 const file='.openclaw/tasks/'+name+'.json'
 const def=parseRepositoryTask(await git(g,'show',head+':'+file))
 return {head,name,file,title:def.title,steps:def.steps.map(s=>[s.runtime,s.script,...s.args].join(' '))}
}
async function client(g){
 const found=await existingRepositoryBinding(g.repo)
 if(!found?.generic||found.binding.projectKey!==g.key)throw Error('not_enrolled')
 return (method,args)=>projectExecution('openclaw_project_'+method,args,{binding:found.binding})
}
export async function result(g,operation_id){
 const call=await client(g)
 const r=await call('result',{operation_id})
 let log=''
 if(finalExecution(r.state)&&r.action==='repository_task'){
  const page=await call('report',{operation_id})
  if(page.logText){
   const last=page.nextOffset?await call('report',{operation_id,offset:Math.max(0,page.totalCharacters-1600)}):page
   log=(last.logText||'').slice(-1600)
  }
 }
 return {operation_id,state:r.state,reason:r.reason,log}
}
export async function execute(g,job,conversation_key,record,signal){
 const call=await client(g)
 if(job.head!==await git(g,'rev-parse','HEAD'))throw Error('head_changed')
 async function submit(action,fields){
  signal?.throwIfAborted()
  const operation_id='chat_'+randomUUID()
  await record({operation_id,action,state:'starting'})
  let r=await call('execute',{action,conversation_key,operation_id,...fields})
  for(let n=0;n<900&&!finalExecution(r.state)&&['accepted','queued','running','starting'].includes(r.state);n++){
   await sleep(1000)
   r=await call('result',{operation_id})
  }
  const out=finalExecution(r.state)&&r.state!=='blocked'?await result(g,operation_id):{operation_id,state:r.state,reason:r.reason}
  await record({...out,action})
  return out
 }
 if(job.name!=='@sync'){
  const checked=await plan(g,job.name)
  if(checked.head!==job.head)throw Error('head_changed')
  return submit('repository_task',{expected_commit:job.head,task_file:checked.file})
 }
 const fetch=await submit('repository_fetch',{})
 if(fetch.state!=='passed')return fetch
 const sha=await git(g,'rev-parse','refs/remotes/origin/'+g.branch)
 if(sha===job.head)return {...fetch,head:sha}
 if(await git(g,'branch','--show-current')!==g.branch||await git(g,'rev-parse','HEAD')!==job.head)throw Error('head_changed')
 return {...await submit('repository_sync',{expected_commit:sha}),head:sha}
}
