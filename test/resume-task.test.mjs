import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as pause} from 'node:timers/promises'
import {createChat,models,selectLocalModel} from '../console/local-chat.mjs'
import {resumeTask} from '../console/chat-projects.mjs'

const g={key:'demo',slug:'owner/demo',branch:'main'}
const job={id:'proposal',used:true,repository:g.slug,branch:g.branch,head:'abc',name:'test-demo',file:'.openclaw/tasks/test-demo.json'}
const receipt={action:'repository_task',operation_id:'op',state:'failed',conversation:'s',head:job.head,file:job.file,log:'fixture assertion'}
test('recovery rejects unrelated receipts and does not accept a different passed tree',async()=>{
 for(const change of [{action:'repository_fetch'},{conversation:'other'},{file:'other'},{head:'other'},{operation_id:'other'},{state:'passed',tree:'other'}]){
  await assert.rejects(resumeTask(g,job,'s','op',()=>assert.fail(),new AbortController().signal,async()=>({...receipt,...change})),/receipt_mismatch/)
 }
})
test('restart retrieves failed test once, routes diagnosis and never calls execution',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'oc-resume-task-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 await writeFile(join(dir,'projects.json'),JSON.stringify([{id:'demo',name:'demo',key:g.key,memory:''}]))
 const last={state:'running',role:'assistant',taskId:job.id,binding:g.key,steps:[],jobs:[{action:receipt.action,operation_id:'op'}]}
 const session={id:'s',project:'demo',messages:[{role:'assistant',state:'done',steps:[],proposal:job,content:'test'},last]}
 await writeFile(join(dir,'sessions.json'),JSON.stringify([session]))
 let executions=0,queries=0
 const chat=await createChat(dir,async({model,prompt,emit})=>{
  assert.equal(model,models[1])
  assert.match(prompt,/fixture assertion/)
  emit({part:'diagnosed'})
 },async()=>{executions++},()=>[g],undefined,async()=>{queries++;return receipt})
 const args={action:'resumeTask',jobId:'op',id:'s'}
 await assert.rejects(chat({...args,jobId:'wrong'}))
 await chat(args)
 let data
 do{await pause(10);data=await chat({action:'list',id:'s'})}while(data.active)
 const reply=data.session.messages.at(-1)
 assert.equal(reply.state,'done')
 assert.match(reply.content,/diagnosed/)
 await assert.rejects(chat(args))
 assert.equal(executions,0)
 assert.equal(queries,1)
})
test('model selection prefers task specialist, reuses loaded model and handles missing models',()=>{
 assert.equal(selectLocalModel(models[2],models,[]),models[2])
 assert.equal(selectLocalModel(models[1],models,[models[0]]),models[0])
 assert.equal(selectLocalModel(models[2],[models[1]],[]),models[1])
 assert.throws(()=>selectLocalModel(models[0],[],[]),/model_unavailable/)
})
