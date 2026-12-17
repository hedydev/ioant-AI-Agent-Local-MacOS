import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,rm,realpath,writeFile,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createTeam,pilot} from '../console/team.mjs'
import {moduleCall,teamTools} from '../integrations/chatgpt-openclaw/team-tools.mjs'

async function setup(t){
 const root=await realpath(await mkdtemp(join(tmpdir(),'team-test-')))
 t.after(()=>rm(root,{recursive:true,force:true}))
 const repo=join(root,'project')
 const git=(...args)=>execFileSync('/usr/bin/git',args,{cwd:repo,encoding:'utf8'}).trim()
 await mkdir(join(repo,'apps/web/src/features/explore'),{recursive:true})
 await mkdir(join(repo,'.openclaw/tasks'),{recursive:true})
 git('init','-q','-b','main')
 const path='apps/web/src/features/explore/adventureCombat.ts'
 await writeFile(join(repo,path),'export const damage = 3;\n')
 await writeFile(join(repo,'.openclaw/tasks/validate-adventure-companion-combat.json'),JSON.stringify({schemaVersion:1,title:'Combat',steps:[{name:'test',runtime:'node',script:'scripts/test.js'}]}))
 git('add','.')
 git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','base')
 const g={repo,key:pilot,branch:'main',slug:'hedydev/ioant-g-blockUWorld',origins:[repo]}
 const instance=()=>createTeam({root,grants:()=>[g],run:async(_g,j)=>({state:'passed',tree:j.tree})})
 const service=instance()
 const ui=(action,x)=>service({action,project_key:pilot,...x},true)
 const create=async()=>ui('create',{title:'test',module:'combat',path})
 const call=(action,x)=>instance()({project_key:pilot,action,...x})
 const ticket=({id,ticket,revision})=>({id,ticket,revision,conversation_key:'chat-demo-01'})
 return {repo,git,path,create,ui,call,ticket}
}
test('two workers cannot acquire one file; stale tickets, revisions and nonowners fail',async t=>{
 const {create,call,ui,ticket}=await setup(t)
 const a=ticket(await create()),b=ticket(await create())
 const race=await Promise.allSettled([call('claim',a),call('claim',b)])
 assert.equal(race.filter(x=>x.status==='fulfilled').length,1)
 const winner=race[0].status==='fulfilled'?a:b
 const loser=winner===a?b:a
 await assert.rejects(call('handoff',{...winner,note:'old'}),/revision_conflict/)
 await assert.rejects(call('source',{...winner,conversation_key:'other-chat'}),/not_owner/)
 await assert.rejects(call('source',{...winner,path:'.git/config'}),/outside_scope/)
 const h=await call('handoff',{...winner,revision:2,note:'read and checked'})
 assert.equal(h.history[0].note,'read and checked')
 assert.equal((await call('board',{})).tasks[0].ticket,undefined)
 await ui('reassign',{id:winner.id,revision:h.revision})
 await assert.rejects(call('context',winner),/invalid_ticket/)
 assert.equal((await call('claim',loser)).state,'working')
})
test('only assigned file can be submitted; verified preview publishes only an independent fixture branch',async t=>{
 const {git,repo,path,create,call,ui,ticket}=await setup(t)
 const a=ticket(await create())
 await call('claim',a)
 await writeFile(join(repo,path),'dirty')
 assert.match((await call('source',{...a,path})).text,/damage = 3/)
 const patch={...a,revision:2,note:'adjust damage',path,before:'damage = 3',after:'damage = 4'}
 await assert.rejects(call('patch',{...patch,path:'other.ts'}),/outside_module/)
 await call('patch',patch)
 await assert.rejects(ui('publish',{id:a.id,revision:3}),/invalid_transition/)
 const checked=await ui('test',{id:a.id,revision:3})
 assert.equal(checked.state,'tested')
 const done=await ui('publish',{id:a.id,revision:checked.revision})
 assert.equal(done.state,'published')
 assert.match(git('show',done.published.branch+':'+path),/damage = 4/)
 assert.equal(git('branch','--show-current'),'main')
 assert.equal(await readFile(join(repo,path),'utf8'),'dirty')
})
test('MCP cannot reach operator actions',async()=>{
 assert.equal(teamTools.length,6)
 await assert.rejects(moduleCall('openclaw_module_board',{action:'publish'},{projectKey:pilot}),/invalid_input/)
 await assert.rejects(moduleCall('openclaw_module_board',{},{projectKey:'other'}),/wrong_project/)
})

test('enrolled projects have isolated boards and cannot access pilot tasks',async t=>{
 const {repo,create,ticket}=await setup(t)
 const task=ticket(await create())
 const root=join(repo,'..')
 const grants=()=>[
  {repo,key:pilot,branch:'main',slug:'hedydev/ioant-g-blockUWorld',origins:[repo]},
  {repo,key:'openclaw-workflow',branch:'main',slug:'hedydev/ioant-AI-Agent-Local-MacOS',origins:[repo]}
 ]
 const service=createTeam({root,grants})
 const board=await service({action:'board',project_key:'openclaw-workflow'})
 assert.equal(board.project,'hedydev/ioant-AI-Agent-Local-MacOS')
 assert.deepEqual(board.modules,[])
 assert.deepEqual(board.tasks,[])
 assert.equal((await service({action:'board',project_key:pilot})).tasks.length,1)
 await assert.rejects(service({...task,action:'context',project_key:'openclaw-workflow'}),/unknown_task/)
 await assert.rejects(service({action:'board',project_key:'../escape'}),/wrong_project/)
 await assert.rejects(service({action:'board',project_key:'unenrolled'}),/wrong_project/)
})

test('module registration is operator-only, persistent and project-scoped',async t=>{
 const {repo,path}=await setup(t)
 const root=join(repo,'..')
 const key='another-project'
 const grants=()=>[
  {repo,key,branch:'main',slug:'hedydev/another-project',origins:[repo]},
  {repo,key:pilot,branch:'main',slug:'hedydev/ioant-g-blockUWorld',origins:[repo]}
 ]
 const instance=()=>createTeam({root,grants})
 const module={key:'combat',name:'Combat',test:'validate-adventure-companion-combat',paths:[path]}
 const request={action:'register_module',project_key:key,module}
 await assert.rejects(instance()(request),/forbidden/)
 await assert.rejects(instance()({...request,module:{...module,paths:['.git/config']}},true),/outside_scope/)
 assert.deepEqual(await instance()(request,true),module)
 await assert.rejects(instance()(request,true),/module_exists/)
 assert.deepEqual((await instance()({action:'board',project_key:key})).modules,[module])
 assert.equal((await instance()({action:'board',project_key:pilot})).modules.length,3)
 const task=await instance()({action:'create',project_key:key,module:'combat',path,title:'test'},true)
 assert.equal(task.state,'ready')
})
