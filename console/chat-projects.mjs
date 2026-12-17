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
 if(name==='@sync')return {name,head,steps:['fetch origin/'+g.branch]}
 if(!names.includes(name))throw Error('unknown_task')
 const file='.openclaw/tasks/'+name+'.json'
 const def=parseRepositoryTask(await git(g,'show',head+':'+file))
 return {head,name,file,repository:g.slug,branch:g.branch,title:def.title,steps:def.steps.map(s=>[s.runtime,s.script,...s.args].join(' '))}
}
async function client(g){
 const found=await existingRepositoryBinding(g.repo)
 if(!found?.generic||found.binding.projectKey!==g.key)throw Error('not_enrolled')
 return (method,args,candidate)=>projectExecution('openclaw_project_'+method,args,{binding:found.binding,candidate})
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
 return {operation_id,state:r.state,reason:r.reason,tree:r.testedTree,log,
  action:r.action,conversation:r.conversationKey,head:r.expectedCommit,file:r.taskFile}
}
export async function resumeTask(g,job,session,operation,record,signal,lookup=result){
 for(;;){
  signal.throwIfAborted()
  const r=await lookup(g,operation)
  signal.throwIfAborted()
  if(r.state==='not_found')throw Error('receipt_missing')
  if(r.operation_id!==operation||r.conversation!==session||r.action!=='repository_task'||r.file!==job.file||
     r.head!==job.head||job.repository!==g.slug||job.branch!==g.branch||
     (r.state==='passed'&&r.tree!==job.tree))throw Error('receipt_mismatch')
  if(finalExecution(r.state)){
   await record(r)
   return r
  }
  if(!['accepted','queued','starting','running'].includes(r.state))throw Error('receipt_missing')
  await sleep(1500,undefined,{signal})
 }
}
export async function execute(g,job,conversation_key,record,signal){
 const call=await client(g)
 if(!job.candidate&&job.head!==await git(g,'rev-parse','HEAD'))throw Error('head_changed')
 async function submit(action,fields){
  signal?.throwIfAborted()
  const operation_id='chat_'+randomUUID()
  await record({operation_id,action,state:'starting'})
  let r=await call('execute',{action,conversation_key,operation_id,...fields},job.candidate)
  for(let n=0;n<900&&!finalExecution(r.state)&&['accepted','queued','running','starting'].includes(r.state);n++){
   await sleep(1000,undefined,{signal})
   r=await call('result',{operation_id})
  }
  const out=finalExecution(r.state)&&r.state!=='blocked'?await result(g,operation_id):{operation_id,state:r.state,reason:r.reason}
  await record({...out,action})
  return out
 }
 if(job.name!=='@sync'){
  if(job.repository!==g.slug||job.branch!==g.branch)throw Error('head_changed')
  if(job.candidate){
   if(job.head!==job.candidate.revision||job.file!=='.openclaw/tasks/'+job.name+'.json')throw Error('head_changed')
   return submit('repository_task',{expected_commit:job.head,task_file:job.file,workspace_mode:'isolated'})
  }
  const checked=await plan(g,job.name)
  if(checked.head!==job.head)throw Error('head_changed')
  const sync=await submit('repository_fetch',{})
  if(sync.state!=='passed')return sync
  if(await git(g,'rev-parse','refs/remotes/origin/'+g.branch)!==job.head)throw Error('head_changed')
  return submit('repository_task',{expected_commit:job.head,task_file:checked.file})
 }
 const fetch=await submit('repository_fetch',{})
 if(fetch.state!=='passed')return fetch
 const sha=await git(g,'rev-parse','refs/remotes/origin/'+g.branch)
 return {...fetch,head:sha}
}

export function repositoryIntent(text,entries){
 const match=text.match(/(?:https:\/\/github\.com\/|git@github\.com:|github\.com\/)([\w.-]+\/[\w.-]+)/i)
 const plain=text.match(/^\s*([a-zA-Z0-9_-]+\/[\w.-]+)(?:\/tree\/[^\s]+)?(?:\s|$)/)
 const slug=(match?.[1]||plain?.[1]||text.match(/(?:仓库|项目|repository|repo)\s*[:：]?\s*([\w.-]+\/[\w.-]+)/i)?.[1])?.replace(/\.git$/i,'')
 if(slug){
  if(!/^[a-z0-9][a-z0-9-]*\/[a-z0-9_][a-z0-9._-]{0,99}$/i.test(slug)||/alice|minecraft/i.test(slug))throw Error('invalid_project')
  return {slug,grant:entries.find(e=>e.slug.toLowerCase()===slug.toLowerCase())}
 }
 if(!/项目|仓库|接手|github|repo|代码|开发|了解|工作/i.test(text))return
 const hits=entries.filter(e=>{
  const alias=e.slug.split('/').pop().replace(/^ioant-(g-)?/i,'')
  return alias.length>=4&&text.toLowerCase().includes(alias.toLowerCase())
 })
 if(hits.length===1)return {slug:hits[0].slug,grant:hits[0]}
 // Partial names may only open a read-only reference, never bind a project.
 if(!hits.length&&/了解|看看|做什么|分析|介绍/.test(text)){
  const words=text.toLowerCase().match(/[a-z0-9][a-z0-9_-]{5,}/g)||[]
  const refs=entries.filter(e=>words.some(w=>e.slug.split('/')[1].toLowerCase().startsWith(w+'-')))
  if(refs.length===1)return {slug:refs[0].slug,grant:refs[0],partial:true}
 }
}
export async function enroll(slug,operation_id){
 const {loadWorkspaceAccess,workspaceCandidates,inspectWorkspaceRepository,verifyWorkspaceRoot,repositoryId}=await import('../integrations/chatgpt-openclaw/workspace-access.mjs')
 const {connectWorkspaceProject}=await import('../integrations/chatgpt-openclaw/workspace-connect.mjs')
 const {join}=await import('node:path')
 const {mkdir}=await import('node:fs/promises')
 if(repositoryIntent('https://github.com/'+slug,[])?.slug!==slug)throw Error('invalid_project')
 const access=await loadWorkspaceAccess()
 const folder=slug.split('/')[1]
 const candidates=await workspaceCandidates(access)
 let candidate=candidates.find(c=>c.name.toLowerCase()===folder.toLowerCase())
 if(!candidate){
  const root=access.roots.find(r=>r.path.endsWith('/Documents/workspace'))
  if(!root)throw Error('not_enrolled')
  await verifyWorkspaceRoot(root.path)
  const repo=join(root.path,folder)
  await mkdir(repo,{mode:0o700})
  await exec('/usr/bin/git',['-c','core.hooksPath=/dev/null','clone','--no-recurse-submodules','--','git@github.com:'+slug+'.git',repo],{
   timeout:180000,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_SSH_COMMAND:'/usr/bin/ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10'}
  })
  candidate={repo,repository_id:repositoryId(repo)}
 }
 const checked=await inspectWorkspaceRepository(candidate)
 if(checked.repository.toLowerCase()!=='github.com/'+slug.toLowerCase())throw Error('repository_mismatch')
 const reply=await connectWorkspaceProject({repository_id:candidate.repository_id,operation_id})
 if(reply.state!=='connected')throw Error(reply.reason||'not_enrolled')
 return reply.project_key
}

export async function publicReadme(slug,signal){
 if(!/^[a-z0-9][a-z0-9-]*\/[a-z0-9_][a-z0-9._-]{0,99}$/i.test(slug))throw Error('invalid_project')
 const {stdout}=await exec('/usr/bin/curl',['-q','-fsS','--max-time','9','-H','Accept: application/vnd.github.raw+json','https://api.github.com/repos/'+slug+'/readme'],{signal,timeout:11000,maxBuffer:800000})
 return stdout.replace(/<[^>]+>/g,'').replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\n{3,}/g,'\n\n').trim().slice(0,3400)
}
