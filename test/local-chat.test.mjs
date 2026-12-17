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
