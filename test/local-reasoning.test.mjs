import test from 'node:test'
import assert from 'node:assert/strict'
import {models,reasoningOptions,route} from '../console/local-chat.mjs'

test('GPT-OSS uses High for main answers, tools and followups; routing stays lightweight',()=>{
 const model='gpt-oss:20b'
 assert.equal(route('写代码',model),model)
 const original={model,options:{temperature:0.2,num_predict:1536},think:false}
 for(const settings of [{stream:true},{stream:false,tools:[]},{stream:false}]){
  const req=reasoningOptions({...original,...settings})
  assert.equal(req.think,'high')
  assert.equal(req.options.num_ctx,12288)
  assert.equal(req.options.num_predict,4096)
  assert.equal(req.options.temperature,0.2)
 }
 assert.equal(reasoningOptions({...original,think:'low'}).think,'low')
 assert.equal(original.options.num_predict,1536)
 for(const other of models.filter(m=>m!==model)){
  const req={...original,model:other}
  assert.equal(reasoningOptions(req),req)
 }
 assert.equal(route('你好','auto'),models[0])
})

test('single evaluation rejects unknown scenarios before starting work',async t=>{
 const {createChat}=await import('../console/local-chat.mjs')
 const {mkdtemp,rm}=await import('node:fs/promises')
 const {tmpdir}=await import('node:os')
 const {join}=await import('node:path')
 const dir=await mkdtemp(join(tmpdir(),'oc-high-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const chat=await createChat(dir,undefined,undefined,()=>[])
 await assert.rejects(chat({action:'evaluate',model:'gpt-oss:20b',name:'untrusted'}),/invalid_job/)
 assert.equal((await chat({action:'list'})).active,undefined)
})

test('a failed optional search does not discard verified Git evidence',async()=>{
 const {agentProgress}=await import('../console/agent-progress.mjs')
 const work=agentProgress(null,()=>{})
 work.observe('project',{path:'@git'},'Git main abc1234')
 work.observe('project',{path:'@search'},'No matches')
 assert.equal(work.finish('Git main abc1234',false),'answer')
})
