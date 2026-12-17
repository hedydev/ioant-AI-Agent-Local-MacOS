import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as wait} from 'node:timers/promises'
import {createChat} from '../console/local-chat.mjs'
import {macRequest,validateMac} from '../console/mac-actions.mjs'

test('reject unknown, duplicate, expired or tampered Mac operations',()=>{
 for(const keys of [[],['memory','memory'],['shell'],['__proto__'],['cpu; echo bad'],['memory','hardware','disks','swap','traffic']])assert.throws(()=>macRequest(keys))
 const request=macRequest(['memory'])
 assert.throws(()=>validateMac({...request,expires:Date.now()-1}))
 request.steps[0].argv.push('bad')
 assert.throws(()=>validateMac(request))
})

test('Mac actions need a matching unused approval and retain receipts across restart',{skip:process.platform!=='darwin'},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'oc-mac-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const prior=globalThis.fetch
 t.after(()=>{globalThis.fetch=prior})
 globalThis.fetch=async(url,opts)=>{
  const req=JSON.parse(opts.body)
  assert.match(req.messages[1].content,/vm.swapusage/)
  return Response.json({message:{content:'checked'}})
 }
 const open=()=>createChat(dir,async({emit})=>emit({mac:macRequest(['swap','memory'])}),undefined,()=>[])
 let chat=await open()
 const {id}=await chat({action:'send',prompt:'check'})
 async function last(){
  let data
  do{await wait(10);data=await chat({action:'list',id})}while(data.active)
  return data.session.messages.at(-1)
 }
 const denied=(await last()).mac.id
 await chat({action:'reject',id,jobId:denied})
 await assert.rejects(chat({action:'executeMac',id,jobId:denied}))
 await chat({action:'send',id,prompt:'check again'})
 const jobId=(await last()).mac.id
 await assert.rejects(chat({action:'executeMac',id,jobId:'wrong'}))
 const request={action:'executeMac',id,jobId,keys:['activity']}
 const results=await Promise.allSettled([chat(request),chat(request)])
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
 const reply=await last()
 assert.equal(reply.state,'done')
 assert.match(reply.content,/checked/)
 assert.equal(reply.evidence.length,2)
 assert.match(reply.evidence[0].output,/vm.swapusage/)
 chat=await open()
 await assert.rejects(chat(request))
 assert.equal((await last()).requestId,jobId)
})

test('failed operations trigger bounded alternative checks and a separate permission',async()=>{
 const {followMac}=await import('../console/mac-followup.mjs')
 const request={...macRequest(['cpu']),project:'x',goal:'check',model:'demo'}
 const answer={steps:[],evidence:[{ok:false,tag:'cpu',output:'timeout'}]}
 const replies=[
  {name:'inspect_mac',arguments:{kind:'processes'}},
  {name:'request_mac',arguments:{operations:['cpu','activity','memory']}}
 ]
 let calls=0
 const ollama=async(_,req)=>{
  if(calls)assert.equal(req.messages.at(-1).content,'sample')
  return Response.json({message:{tool_calls:[{function:replies[calls++]}]}})
 }
 const state=await followMac({request,answer,signal:new AbortController().signal,save:async()=>{},ollama,probe:async()=> 'sample'})
 assert.equal(state,'done')
 assert.equal(answer.evidence.length,2)
 assert.deepEqual(answer.mac.keys,['memory'])
 assert.equal(answer.mac.parent,request.id)
 assert.notEqual(answer.mac.id,request.id)
 assert.equal(answer.mac.used,undefined)
})

test('restart resumes saved receipts and never replays missing or completed operations',async t=>{
 const {writeFile}=await import('node:fs/promises')
 const dir=await mkdtemp(join(tmpdir(),'oc-resume-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const mac={...macRequest(['swap','memory']),project:'',used:true,goal:'check',model:'demo'}
 const message={role:'assistant',state:'running',model:'Mac',requestId:mac.id,steps:[],evidence:[{ok:true,tag:'swap',output:'saved-only'}]}
 await writeFile(join(dir,'sessions.json'),JSON.stringify([{id:'s',project:'',messages:[{role:'assistant',state:'done',mac},message]}]))
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 globalThis.fetch=async(_,opts)=>{
  const text=JSON.parse(opts.body).messages[1].content
  assert.match(text,/saved-only/)
  assert.match(text,/未确认执行结果/)
  return Response.json({message:{content:'partial'}})
 }
 const chat=await createChat(dir,undefined,undefined,()=>[])
 const args={action:'resumeMac',id:'s',jobId:mac.id}
 await assert.rejects(chat({...args,action:'executeMac'}))
 await chat(args)
 let data
 do{await wait(10);data=await chat({action:'list',id:'s'})}while(data.active)
 const reply=data.session.messages.at(-1)
 assert.equal(reply.state,'operation_failed')
 assert.match(reply.content,/partial/)
 assert.deepEqual(reply.evidence,message.evidence)
 await assert.rejects(chat(args))
})
