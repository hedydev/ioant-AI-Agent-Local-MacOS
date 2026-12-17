import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {catalog,plan,execute,result} from './chat-projects.mjs'
import {remoteRepo} from './github-chat.mjs'
import {change} from './local-chat.mjs'
import {redactExecutionOutput,executionEnvironment} from '../integrations/chatgpt-openclaw/project-execution-command.mjs'
const exec=promisify(execFile)
export const pilot='repo-ioant-g-blockuworld-dd8717cd46'
const dir='apps/web/src/features/explore/'
const modules=[
 ['adventure','冒险地图','map-guide',['AdventureMapHero.tsx','AdventureMapOverview.tsx','AdventureMapSelection.tsx','adventureMapGuide.ts']],
 ['combat','战斗','companion-combat',['AdventureCombatHeader.tsx','AdventureCombatHotbar.tsx','adventureCombat.ts']],
 ['bag','地面背包','ground-bag',['AdventureGroundBag.tsx']]
].map(([key,name,test,paths])=>({key,name,test:'validate-adventure-'+test,paths:paths.map(p=>dir+p)}))
function requireThat(ok,msg='invalid_input'){if(!ok)throw Error(msg)}
const clean=(s,n)=>{requireThat(typeof s==='string'&&s.trim()&&s.length<=n);return s.trim()}
const end=['closed','cancelled']
const allowed=p=>/^(?:docs\/current\/[\w.-]+\.md|apps\/web\/(?:src|test)\/[\w./-]+\.(?:ts|tsx|css))$/.test(p)&&!/(?:\/\.|secret|credential|password|token|private.key)/i.test(p)
const baseDir=join(homedir(),'Library/Application Support/ioant-openclaw-ops/team')
export function createTeam({root=baseDir,grants=catalog,run=execute,lookup=result}={}){
 function transaction(projectKey,fn){
  mkdirSync(root,{recursive:true,mode:0o700})
  const db=new DatabaseSync(join(root,projectKey===pilot?'pilot.sqlite':`project-${projectKey}.sqlite`))
  try{
   db.exec('PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS modules(key TEXT PRIMARY KEY, data TEXT NOT NULL); BEGIN IMMEDIATE')
   const all=db.prepare('SELECT data FROM tasks ORDER BY rowid DESC').all().map(x=>JSON.parse(x.data))
   const registered=db.prepare('SELECT data FROM modules ORDER BY key').all().map(x=>JSON.parse(x.data))
   const value=fn(all,t=>db.prepare('INSERT OR REPLACE INTO tasks VALUES(?,?)').run(t.id,JSON.stringify(t)),registered,m=>db.prepare('INSERT INTO modules VALUES(?,?)').run(m.key,JSON.stringify(m)))
   db.exec('COMMIT')
   return value
  }finally{db.close()}
 }
 return async function team(a,operator=false){
  const key=a?.project_key
  requireThat(typeof key==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(key),'wrong_project')
  const g=grants().find(r=>r.key===key&&r.branch==='main')
  requireThat(g&&(key!==pilot||g.slug==='hedydev/ioant-g-blockUWorld'),'wrong_project')
  const defaults=key===pilot?modules:[]
  const transact=fn=>transaction(key,fn)
  const git=async(...args)=>(await exec('/usr/bin/git',['--no-replace-objects','--literal-pathspecs',...args],{cwd:g.repo,env:executionEnvironment(),timeout:10000,maxBuffer:2000000})).stdout
  const head=async()=>(await git('rev-parse','HEAD')).trim()
  const list=()=>transact(all=>all)
  const view=t=>{
   const {ticket,owner,...rest}=t
   if(!operator)delete rest.patch
   return operator?{...rest,ticket,owner}:rest
  }
  const action=a.action
  if(action==='register_module'){
   requireThat(operator,'forbidden')
   const m=a.module
   requireThat(m&&typeof m.key==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(m.key),'invalid_module')
   requireThat(typeof m.test==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(m.test),'invalid_module')
   requireThat(Array.isArray(m.paths)&&m.paths.length>0&&m.paths.length<=100&&m.paths.every(p=>typeof p==='string'&&allowed(p)),'outside_scope')
   const entry={key:m.key,name:clean(m.name,100),test:m.test,paths:[...new Set(m.paths)]}
   const job=await plan(g,entry.test)
   for(const p of entry.paths)requireThat((await git('ls-tree',job.head,'--',p)).startsWith('100644 '),'missing_file')
   return transact((_rows,_put,registered,insert)=>{
    requireThat(![...defaults,...registered].some(x=>x.key===entry.key),'module_exists')
    insert(entry)
    return entry
   })
  }
  const projectModules=transact((_rows,_put,registered)=>[...defaults,...registered])
  if(action==='board'){
   const revision=await head()
   return {project:g.slug,revision,modules:projectModules,tasks:list().slice(0,100).map(t=>operator?view(t):{id:t.id,module:t.module,state:t.state,revision:t.revision,title:t.title})}
  }
  if(operator&&action==='create'){
   const m=projectModules.find(x=>x.key===a.module)
   requireThat(m&&m.paths.includes(a.path),'outside_module')
   const job=await plan(g,m.test)
   requireThat((await git('ls-tree',job.head,'--',a.path)).startsWith('100644 '),'missing_file')
   const t={id:randomUUID(),ticket:randomUUID(),module:m.key,path:a.path,title:clean(a.title,300),state:'ready',revision:1,job,history:[],time:Date.now()}
   return transact((all,put)=>{put(t);return view(t)})
  }
  const all=list(),t=all.find(x=>x.id===a.id)
  requireThat(t,'unknown_task')
  if(!operator){
   requireThat(t.ticket===a.ticket&&typeof a.conversation_key==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{7,63}$/.test(a.conversation_key),'invalid_ticket')
   if(action!=='claim'||t.state!=='ready')requireThat(t.owner===a.conversation_key,'not_owner')
  }
  const update=(state,fields={},note)=>{
   const before=t.revision
   const next={...t,...fields,state,time:Date.now(),revision:before+1}
   if(note)next.history=[...t.history,{note,state,time:next.time,revision:next.revision}].slice(-40)
   transact((rows,put)=>{
    requireThat(rows.find(x=>x.id===t.id)?.revision===before,'revision_conflict')
    if(state==='working')requireThat(!rows.some(x=>x.id!==t.id&&x.state!=='ready'&&!end.includes(x.state)&&x.path===t.path),'file_busy')
    put(next)
   })
   Object.assign(t,next)
   return view(t)
  }
  if(!operator&&action==='context'){
   return {...view(t),currentHead:await head(),previous:all.filter(x=>x.id!==t.id&&x.module===t.module&&x.history.length).slice(0,3).map(x=>({title:x.title,head:x.job.head,state:x.state,last:x.history.at(-1)}))}
  }
  if(!operator&&action==='source'){
   requireThat(['working','review','tested','failed'].includes(t.state),'inactive_task')
   const paths=(await git('ls-tree','-r','--name-only',t.job.head,'--','docs/current','apps/web/src','apps/web/test')).split('\n').filter(allowed)
   const offset=a.offset??0
   requireThat(Number.isSafeInteger(offset)&&offset>=0&&offset<2000000)
   if(!a.path){
    const q=(a.query||'').toLowerCase()
    const hits=paths.filter(p=>p.toLowerCase().includes(q))
    return {head:t.job.head,total:hits.length,paths:hits.slice(offset,offset+50)}
   }
   requireThat(paths.includes(a.path),'outside_scope')
   const ref=t.job.head+':'+a.path
   requireThat((await git('ls-tree',t.job.head,'--',a.path)).startsWith('100644 '),'outside_scope')
   const text=redactExecutionOutput(await git('show',ref))
   return {head:t.job.head,path:a.path,text:text.slice(offset,offset+6000),next:offset+6000<text.length?offset+6000:null}
  }
  requireThat(a.revision===t.revision,'revision_conflict')
  if(!operator&&action==='claim'&&t.state==='ready'){
   requireThat(await head()===t.job.head,'head_changed')
   return update('working',{owner:a.conversation_key})
  }
  if(!operator&&action==='handoff'&&['working','failed'].includes(t.state)){
   return update(a.review?'review':t.state,{},clean(a.note,1800))
  }
  if(!operator&&action==='patch'&&['working','failed'].includes(t.state)){
   requireThat(a.path===t.path,'outside_module')
   requireThat(await head()===t.job.head,'head_changed')
   const patch=await remoteRepo(g.repo,async remote=>{
    requireThat(remote.revision===t.job.head,'head_changed')
    return change(g.repo,{path:t.path,before:a.before,after:a.after},false,remote)
   },g.origins[0],g.branch)
   return update('review',{patch,receipt:null},clean(a.note,1800))
  }
  requireThat(operator,'forbidden')
  if(action==='cancel'&&['ready','working','failed','review','tested'].includes(t.state))return update('cancelled')
  if(action==='reassign'&&['working','failed','ready'].includes(t.state))return update('ready',{ticket:randomUUID(),owner:null,patch:null,receipt:null})
  if(action==='return'&&['review','tested'].includes(t.state))return update('working',{patch:null,receipt:null},clean(a.note,600))
  if(action==='close'&&(t.state==='published'||t.state==='review'&&!t.patch))return update('closed')
  function settle(r){
   const passed=r.state==='passed'&&r.tree===t.patch.tree
   const failed=r.state==='failed'||r.state==='blocked'
   return update(passed?'tested':failed?'failed':'unknown',{receipt:r})
  }
  if(action==='test'&&t.state==='review'&&t.patch){
   requireThat(await head()===t.job.head,'head_changed')
   update('testing')
   try{
    const out=await run(g,{...t.job,tree:t.patch.tree,candidate:t.patch},t.id,async receipt=>{update('testing',{receipt})},new AbortController().signal)
    return settle(out)
   }catch{return update('unknown')}
  }
  if(action==='receipt'&&['testing','unknown'].includes(t.state)&&t.receipt?.operation_id){
   const r=await lookup(g,t.receipt.operation_id)
   requireThat(r.conversation===t.id&&r.file===t.job.file&&r.head===t.job.head,'receipt_mismatch')
   return settle(r)
  }
  if(action==='publish'&&t.state==='tested'&&t.patch&&t.receipt?.tree===t.patch.tree){
   update('publishing')
   try{
    const published=await remoteRepo(g.repo,r=>change(g.repo,t.patch,true,r),g.origins[0],g.branch)
    return update('published',{published})
   }catch{return update('push_unknown')}
  }
  throw Error('invalid_transition')
 }
}
export const pilotTeam=createTeam()
