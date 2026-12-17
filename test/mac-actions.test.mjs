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
