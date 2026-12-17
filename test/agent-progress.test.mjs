import test from 'node:test'
import assert from 'node:assert/strict'
import {agentProgress} from '../console/agent-progress.mjs'

test('multiple requirements need distinct evidence and failed calls cannot complete them',()=>{
 const events=[]
 const work=agentProgress({route:'local',checks:['source','git','source','shell']},e=>events.push(e))
 work.observe('project',{path:'@git'},'abc123')
 work.observe('project',{path:'foo.ts'},'Unavailable')
 assert.match(work.finish('已完成',true),/source/)
 work.observe('project',{path:'bar.ts'},'export const a=1')
 assert.equal(work.finish('result',true),'answer')
 assert.deepEqual(events.at(-1).progress.missing,[])
})

test('missing receipts trigger bounded replanning and cannot authorize actions',()=>{
 const work=agentProgress({route:'local',checks:['run']},()=>{})
 work.observe('project',{path:'@tasks'},'test-ui')
 for(let n=0;n<2;n++)assert.match(work.finish('测试已经通过',true),/run/)
 assert.equal(work.finish('测试已经通过',true),'blocked')
})

test('normal chat needs no action and unavailable probes never count',()=>{
 assert.equal(agentProgress(null,()=>{}).finish('hello',true),'answer')
 const probe=agentProgress({route:'local',checks:['processes']},()=>{})
 probe.observe('inspect_mac',{kind:'processes'},'PID CPU% RSSKiB name\n/bin/ps unavailable')
 assert.equal(probe.finish('done',false),'blocked')
})

test('missing plan categories can be repaired without exposing history',async()=>{
 const {decide}=await import('../console/verification.mjs')
 let calls=0
 const d=await decide('看内存和 CPU 进程','demo',null,async(_,req)=>{
  assert.equal(req.messages.length,2)
  return Response.json({message:{content:calls++?'system, processes, bad':'{"goal":"检查电脑","route":"local","checks":[]}'}})
 })
 assert.deepEqual(d.checks,['system','processes'])
})

test('agent suppresses unsupported drafts, retries, and returns only the evidenced answer',async t=>{
 const {run,models}=await import('../console/local-chat.mjs')
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 let n=0
 const events=[]
 globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/ps'))return Response.json({models:[]})
  const body=JSON.parse(options.body)
  if(!body.stream)return Response.json({message:{content:'{"route":"local","checks":["system"]}'}})
  const responses=[
   {content:'我会检查，稍等。'},
   {tool_calls:[{function:{name:'inspect_mac',arguments:{kind:'invalid'}}}]},
   {content:'已完成，没有异常。'},
   {tool_calls:[{function:{name:'inspect_mac',arguments:{kind:'system'}}}]},
   {content:'checked'}
  ]
  return new Response(JSON.stringify({message:responses[n++],done:true})+'\n')
 }
 await run({prompt:'查系统',model:models[0],signal:AbortSignal.timeout(40000),emit:e=>events.push(e)})
 assert.equal(n,5)
 assert.equal(events.map(e=>e.part).join(''),'checked')
 assert.equal(events.filter(e=>e.progress?.phase==='retry').length,2)
 assert.ok(events.some(e=>e.evidence?.output.includes('sw_vers')))
})
