import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,symlink,writeFile} from 'node:fs/promises'
import {realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import {createChat,repository,route,models} from '../console/local-chat.mjs'
import {createConsoleServer} from '../console/http-server.mjs'
async function temp(t){
 const root=await mkdtemp(join(realpathSync(tmpdir()),'oc-chat-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 return root
}
test('automatic and manual selection are local only',()=>{
 assert.equal(route('你好','auto'),models[0])
 assert.equal(route('写代码','auto'),models[1])
 assert.equal(route('写代码',models[2]),models[2])
 assert.throws(()=>route('','cloud'))
})
test('only tracked regular source files within root',async t=>{
 const root=await temp(t)
 const git=(...a)=>execFileSync('/usr/bin/git',a,{cwd:root})
 git('init','-q')
 await writeFile(join(root,'README.md'),'hello')
 await symlink('/etc/hosts',join(root,'linked.md'))
 await writeFile(join(root,'main.ts'),'export const version=1')
 await writeFile(join(root,'main.test.ts'),'assert(version===1)')
 git('add','.')
 await writeFile(join(root,'hidden.md'),'hidden')
 git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','sample')
 const read=await repository(root)
 assert.match(await read({path:'@git'}),/sample/)
 assert.equal(await read({path:'@handoff'}),'Unavailable')
 const excerpts=await read({path:'@handoff'},true)
 assert.deepEqual(excerpts.map(x=>x.file),['main.ts','main.test.ts'])
 assert.match(excerpts[0].text,/version=1/)
 const base=execFileSync('/usr/bin/git',['rev-parse','--short=8','HEAD'],{cwd:root}).toString().trim()
 await writeFile(join(root,'main.ts'),'export const version=2')
 git('-c','user.name=Test','-c','user.email=test@example.org','commit','-am','update')
 const delta=await read({path:'@handoff',query:'源码 '+base},true)
 assert.match(delta[0].text,/多 1 次提交/)
 assert.equal(await read({path:'README.md'}),'hello')
 for(const path of ['linked.md','../README.md','hidden.md','.git/config'])assert.equal(await read({path}),'Unavailable')
})
test('single job, stop, persistence, scoped history and deletion',async t=>{
 const dir=await temp(t)
 const chat=await createChat(dir,async({signal,emit,prompt,history})=>{
  if(prompt==='wait')await wait(5000,null,{signal})
  emit({part:String(history.length)})
 })
 const {id}=await chat({action:'send',prompt:'wait'})
 await assert.rejects(chat({action:'send',prompt:'other'}),/busy/)
 await chat({action:'stop',id})
 const list=()=>chat({action:'list',id})
 while((await list()).active)await wait(5)
 assert.equal((await list()).session.messages.at(-1).state,'stopped')
 await assert.rejects(chat({action:'send',project:'../',prompt:'test',id}))
 await chat({action:'send',id,prompt:'test'})
 while((await list()).active)await wait(5)
 await wait(50)
 const restored=await createChat(dir)
 assert.equal((await restored({action:'list',id})).session.messages.at(-1).content,'0')
 await restored({action:'delete',id})
 assert.equal((await restored({action:'list'})).sessions.length,0)
})
test('workbench rejects unauthenticated, cross-origin and unrelated requests',async t=>{
 const app=createConsoleServer({diagnostics:{record(){}}},{chat:async()=>({})})
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r))
 t.after(()=>app.server.close())
 const post=(origin,token,path='/api/chat')=>fetch(app.origin+path,{method:'POST',headers:{origin,'x-console-token':token}})
 assert.equal((await post(app.origin,'wrong')).status,403)
 assert.equal((await post('https://example.org',app.token)).status,403)
 assert.equal((await post(app.origin,app.token,'/api/aws')).status,404)
 assert.equal((await post(app.origin,app.token)).status,200)
})
test('Git inspection and exact replacement reject drift, duplicates and links',async t=>{
 const {change}=await import('../console/local-chat.mjs')
 const root=await temp(t)
 const git=(...a)=>execFileSync('/usr/bin/git',a,{cwd:root})
 git('init','-q')
 const path='example.ts',file=join(root,path)
 await writeFile(file,'let a=1; let b=1;')
 await symlink('/etc/hosts',join(root,'unsafe.ts'))
 git('add','.')
 git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','initial')
 const edit={path,before:'a=1',after:'a=2'}
 const read=await repository(root)
 assert.match(await read({path:'@search',query:'a=1'}),/example.ts:1/)
 assert.match(await read({path:'@log',query:path}),/initial/)
 await assert.rejects(change(root,{...edit,path:'unsafe.ts'}))
 await assert.rejects(change(root,{...edit,path:'../example.ts'}))
 await assert.rejects(change(root,{...edit,before:'=1'}))
 const preview=await change(root,edit)
 assert.equal(await read({path}),'let a=1; let b=1;')
 await writeFile(file,'let a=1; let b=3;')
 await assert.rejects(change(root,preview,true),/file_changed/)
 await change(root,await change(root,edit),true)
 assert.equal(await read({path}),'let a=2; let b=3;')
 assert.match(await read({path:'@diff',query:path}),/a=2/)
 assert.equal(git('diff','--cached').length,0)
})
test('remote preview uses main, pushes a new branch only and keeps dirty clones untouched',async t=>{
 const {change}=await import('../console/local-chat.mjs')
 const {remoteRepo}=await import('../console/github-chat.mjs')
 const root=await temp(t),bare=await temp(t)
 const git=(...a)=>execFileSync('/usr/bin/git',a,{cwd:root}).toString().trim()
 git('init','-b','main','-q')
 const path='file.ts'
 await writeFile(join(root,path),'const n=1\n')
 git('add','.')
 git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','sample')
 git('clone','--bare','-q',root,bare)
 await writeFile(join(root,path),'local dirty')
 const patch=await remoteRepo(root,async remote=>{
  const read=await repository(root,remote)
  assert.match(await read({path:'@git'}),/sample/)
  assert.match(await read({path:'@search',query:'const'}),/file.ts/)
  return change(root,{path,before:'n=1',after:'n=2'},false,remote)
 },bare)
 const result=await remoteRepo(root,remote=>change(root,patch,true,remote),bare)
 assert.equal(git('--git-dir='+bare,'show',result.branch+':file.ts'),'const n=2')
 assert.equal(git('--git-dir='+bare,'show','main:file.ts'),'const n=1')
 assert.equal(await (await repository(root))({path}),'local dirty')
 await assert.rejects(remoteRepo(root,remote=>change(root,{...patch,revision:'old'},true,remote),bare),/file_changed/)
})

test('project memory persists across chats and models without leaking to another project',async t=>{
 const root=await temp(t)
 const infer=async({emit,memory})=>emit({part:memory||'blank'})
 let chat=await createChat(root,infer,undefined,undefined,async()=>'README')
 const a=await chat({action:'create',name:'Project one'})
 const b=await chat({action:'create',name:'Project two'})
 await assert.rejects(chat({action:'create',name:'Invalid',key:'arbitrary'}))
 async function send(project,prompt){
  const {id}=await chat({action:'send',project,prompt,model:models[3]})
  let d
  do{await wait(10);d=await chat({action:'list',id})}while(d.active)
  return d.session.messages.at(-1).content
 }
 await send(a.id,'记住：验收在周五')
 await wait(40)
 chat=await createChat(root,infer,undefined,undefined,async()=>'README')
 assert.match(await send(a.id,'何时验收'),/周五/)
 assert.equal(await send(b.id,'何时验收'),'blank')
 assert.equal((await chat({action:'memory',project:a.id})).journal.length,2)
 const request=await chat({action:'send',project:b.id,prompt:'https://github.com/unknown/never-authorized'})
 while((await chat({action:"list",id:request.id})).active)await wait(10)
 const snapshot=await chat({action:'list',id:request.id})
 assert.equal(snapshot.session.messages.at(-1).link.slug,'unknown/never-authorized')
 assert.equal(snapshot.spaces.find(x=>x.id===b.id).repo,undefined)
 await assert.rejects(chat({action:'enroll',id:request.id,jobId:'wrong'}))
})
test('GitHub links resolve only to enrolled targets',async()=>{
 const {linked}=await import('../console/chat-projects.mjs')
 const grants=[{slug:'team/sample'}]
 assert.equal(linked('接手 git@github.com:team/sample.git',grants),grants[0])
 assert.equal(linked('https://github.com/team/Sample',grants),grants[0])
 assert.throws(()=>linked('https://github.com/team/other',grants))
})

test('MCP proposal runs only once and a failed check goes to the model with retest context',async t=>{
 const dir=await temp(t),repo=await temp(t)
 const git=(...args)=>execFileSync('/usr/bin/git',args,{cwd:repo})
 git('init','-q')
 const {mkdir}=await import('node:fs/promises')
 await mkdir(join(repo,'.openclaw/tasks'),{recursive:true})
 await writeFile(join(repo,'.openclaw/tasks/test-hud.json'),JSON.stringify({schemaVersion:1,title:'HUD',steps:[{name:'hud',runtime:'node',script:'scripts/hud.js'}]}))
 git('add','.')
 git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','sample')
 let count=0
 const chat=await createChat(dir,async({prompt,emit,actions})=>{
  assert.match(prompt,/fixture assertion/)
  assert.equal(actions,null)
  emit({part:'diagnosis',patch:{path:'hud.ts',id:'patch'+count,repository:'example/demo',revision:git('rev-parse','HEAD').toString().trim(),tree:String(count).repeat(40)}})
 },async(g,job)=>{
  count++
  if(count>1)assert.equal(job.candidate.tree,job.tree)
  if(count===3)return {state:'passed',tree:job.tree}
  return {state:'failed',log:'fixture assertion'}
 },()=>[{key:'demo',slug:'example/demo',repo}])
 const {id:project}=await chat({action:'create',name:'Demo',key:'demo'})
 const {id}=await chat({action:'send',project,prompt:'请运行 test-hud'})
 async function last(){
  let d
  do{await wait(10);d=await chat({action:'list',id})}while(d.active)
  return d.session.messages.at(-1)
 }
 const jobId=(await last()).proposal.id
 assert.equal(count,0)
 await chat({action:'execute',id,jobId})
 const reply=await last()
 assert.equal(reply.patch.retest,'test-hud')
 assert.match(reply.content,/diagnosis/)
 await assert.rejects(chat({action:'execute',id,jobId}))
 assert.equal(count,1)
 const request={action:'reviewTest',id,patchId:'patch1',name:'test-hud'}
 await assert.rejects(chat({...request,name:'deploy-app'}))
 await chat({action:'reject',id,jobId:reply.proposal.id})
 await assert.rejects(chat({action:'execute',id,jobId:reply.proposal.id}))
 await chat(request)
 const check=(await last()).proposal
 assert.equal(count,1)
 await chat({action:'execute',id,jobId:check.id})
 const retry=await last()
 assert.equal(reply.patch.verification.state,'failed')
 await assert.rejects(chat(request))
 await assert.rejects(chat({action:'execute',id,jobId:check.id}))
 await chat({action:'execute',id,jobId:retry.proposal.id})
 await last()
 assert.equal(retry.patch.verification.state,'passed')
 assert.equal(count,3)
})

test('free conversation becomes project work without losing requirements',async t=>{
 const dir=await temp(t)
 const g={key:'test',slug:'team/example-app',repo:dir,branch:'main'}
 execFileSync('/usr/bin/git',['init','-q'],{cwd:dir})
 execFileSync('/usr/bin/git',['-c','user.name=T','-c','user.email=t@example.org','commit','--allow-empty','-qm','first'],{cwd:dir})
 const chat=await createChat(dir,async({history,emit,project})=>emit({part:project+' '+history[0]?.content}),async()=>({state:'passed'}),()=>[g])
 const {id}=await chat({action:'send',prompt:'Keep the title green'})
 const poll=async()=>{
  let d
  do{await wait(10);d=await chat({action:'list',id})}while(d.active)
  return d.session
 }
 await poll()
 await chat({action:'send',id,prompt:'接手 https://github.com/team/example-app'})
 const s=await poll()
 assert.ok(s.project)
 assert.match(s.messages.at(-1).content,/team\/example-app Keep the title green/)
})
test('tool observations distinguish missing results from evidence and exclude stale links',async()=>{
 const {rss,observe}=await import('../console/workbench-tools.mjs')
 const row=(link,date)=>'<item><title>headline</title><link>'+link+'</link><pubDate>'+date+'</pubDate></item>'
 const now=Date.now()
 assert.equal(rss(row('javascript:bad',new Date())+row('https://stale',new Date(0))+row('https://valid',new Date()),true,now+1000).length,1)
 const events=[]
 const text=await observe({function:{name:'inspect_mac',arguments:{kind:'listeners'}}},null,event=>events.push(event),null,async()=> 'sample:18520')
 assert.equal(events.at(-1).evidence.output,text)
})

test('agent handles multiple calls, reads observations and changes approach on error',async t=>{
 const {run}=await import('../console/local-chat.mjs')
 const old=globalThis.fetch
 t.after(()=>{globalThis.fetch=old})
 let round=0
 const call=(name,args)=>({function:{name,arguments:args}})
 globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/ps'))return Response.json({models:[]})
  const {messages,tools}=JSON.parse(options.body)
  if(!tools)return Response.json({message:{content:'{"route":"local"}'}})
  assert.ok(tools.some(x=>x.function.name==='inspect_mac'))
  let message
  if(!round)message={tool_calls:[call('inspect_mac',{kind:'unknown'}),call('search_web',{kind:'search',query:'secret@example.org'})]}
  else if(round===1){
   assert.deepEqual(messages.slice(-2).map(m=>m.tool_name),['inspect_mac','search_web'])
   assert.match(messages.at(-1).content,/公开关键词/)
   message={tool_calls:[call('inspect_mac',{kind:'system'})]}
  }else{
   assert.match(messages.at(-1).content,/sw_vers/)
   message={content:'verified'}
  }
  round++
  return new Response(JSON.stringify({message,done:true})+'\n')
 }
 const events=[]
 await run({prompt:'check system',model:models[0],signal:AbortSignal.timeout(15000),emit:e=>events.push(e)})
 assert.equal(round,3)
 assert.equal(events.at(-1).part,'verified')
 assert.ok(events.some(e=>e.evidence))
})

test('verification discards invented query terms, irrelevant pages and duplicate sources',async()=>{
 const {verify}=await import('../console/verification.mjs')
 const queries=[]
 const rows=await verify({route:'web',query:'示例品牌 hiddenword'},'示例品牌换了负责人吗',new AbortController().signal,async({query})=>{
  queries.push(query)
  return [{title:'词典',summary:'示',url:'https://wrong.example'},{title:'示例品牌公告',summary:'announcement',url:'https://source.example/1'}]
 },()=>{})
 assert.equal(queries.length,2)
 assert.ok(queries.every(q=>!q.includes('hiddenword')))
 assert.deepEqual(rows.map(r=>r.domain),['source.example'])
})
test('the verification decision is local and isolated from conversation history',async()=>{
 const {decide}=await import('../console/verification.mjs')
 const query='What changed?'
 const result=await decide(query,models[0],null,async(_,req)=>{
  assert.equal(req.messages.length,2)
  assert.equal(req.messages[1].content,query)
  return Response.json({message:{content:'{"route":"web","query":"changed"}'}})
 })
 assert.equal(result.route,'web')
})

test('a named second repository is read in isolation without rebinding or exposing edit tools',async t=>{
 const dir=await temp(t),repo=await temp(t)
 const git=(...args)=>execFileSync('/usr/bin/git',args,{cwd:repo})
 git('init','-q')
 git('-c','user.name=T','-c','user.email=t@example.org','commit','--allow-empty','-qm','first')
 const grants=()=>[{key:'home',slug:'owner/home-app',repo:dir},{key:'ref',slug:'owner/design-books',repo}]
 let received
 const chat=await createChat(dir,async args=>{received=args;args.emit({part:'summary'})},undefined,grants)
 const {id:project}=await chat({action:'create',name:'home',key:'home'})
 await chat({action:'memory',project,memory:'unrelated information'})
 const {id}=await chat({action:'send',project,prompt:'读取github仓库，design-books，了解后告诉我'})
 let d
 do{await wait(10);d=await chat({action:'list',id})}while(d.active)
 assert.equal(received.project,'owner/design-books')
 assert.equal(received.root,repo)
 assert.equal(received.memory,'')
 assert.equal(received.actions,undefined)
 assert.ok(received.reference.revision)
 assert.equal(d.spaces.find(x=>x.id===project).repo,'owner/home-app')
 assert.equal((await chat({action:'memory',project})).journal.length,0)
})

test('permission survives a followup and denial prevents execution',async t=>{
 const root=await temp(t)
 const chat=await createChat(root,async()=>{},undefined,()=>[],async()=> 'A public README')
 const {id}=await chat({action:'send',prompt:'team/example/tree/main 这个项目'})
 await wait(30)
 const {session}=await chat({action:'list',id})
 const jobId=session.messages.at(-1).link.id
 await chat({action:'send',id,prompt:'clone吧'})
 await wait(30)
 assert.equal((await chat({action:'readme',id,jobId})).text,'A public README')
 await chat({action:'reject',id,jobId})
 await assert.rejects(chat({action:'enroll',id,jobId}))
 await assert.rejects(chat({action:'reject',id,jobId}))
})
test('only an approved remote patch is published once and the local checkout is preserved',async t=>{
 const dir=await temp(t),root=await temp(t),bare=await temp(t)
 const git=(...args)=>execFileSync('/usr/bin/git',args,{cwd:root}).toString().trim()
 git('init','-q','-b','main')
 await writeFile(join(root,'file.ts'),'const a=1\n')
 git('add','.')
 git('-c','user.name=T','-c','user.email=t@example.org','commit','-qm','first')
 git('clone','--bare','-q',root,bare)
 await writeFile(join(root,'file.ts'),'dirty')
 const {remoteRepo}=await import('../console/github-chat.mjs')
 const {change}=await import('../console/local-chat.mjs')
 const g={slug:'team/source',key:'repo',repo:root,origins:[bare],branch:'main'}
 const chat=await createChat(dir,async({emit})=>{
  const patch=await remoteRepo(root,remote=>change(root,{path:'file.ts',before:'a=1',after:'a=2'},false,remote),bare)
  emit({patch:{...patch,repository:g.slug}})
 },undefined,()=>[g])
 const {id:project}=await chat({action:'create',key:g.key,name:'demo'})
 const {id}=await chat({action:'send',project,prompt:'edit'})
 let d
 do{await wait(30);d=await chat({action:'list',id})}while(d.active)
 const patchId=d.session.messages.at(-1).patch.id
 await chat({action:'apply',id,patchId})
 await assert.rejects(chat({action:'apply',id,patchId}))
 assert.equal(git('--git-dir='+bare,'show','openclaw/'+patchId+':file.ts'),'const a=2')
 assert.equal(git('--git-dir='+bare,'show','main:file.ts'),'const a=1')
 assert.equal(await (await repository(root))({path:'file.ts'}),'dirty')
})

test('overview follows project-specific handoff, issue notes and entry points',async()=>{
 const {overviewParts,overviewRequest}=await import('../console/project-overview.mjs')
 const {repositoryIntent}=await import('../console/chat-projects.mjs')
 const prompt='你看看我的git仓库，有个ioant-workbench项目，你先看看项目做什么'
 const g={slug:'team/ioant-workbench-agent'}
 assert.equal(repositoryIntent(prompt,[g]).partial,true)
 assert.equal(repositoryIntent(prompt,[g,{slug:'team/ioant-workbench-web'}]),undefined)
 for(const text of [prompt,'你直接自己去了解项目的所有代码吗','ioant-workbench-agent，这个，本地已经拉取项目了'])assert.ok(overviewRequest(text,g.slug))
 assert.equal(overviewRequest('修改项目架构',g.slug),false)
 const files=['AGENTS.md','docs/AI_INDEX.md','docs/HANDOFF_2026-09-10.md','docs/HANDOFF_2026-10-16.md','docs/BUG_ISSUES.md','src/main.rs','apps/web/index.ts']
 const parts=await overviewParts(async({path},internal)=>internal?files:'text')
 assert.deepEqual(parts.map(p=>p.file),[files[0],files[1],...files.slice(3,5),'目录概览',...files.slice(5)])
})
