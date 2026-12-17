import test from 'node:test'
import assert from 'node:assert/strict'
import {access,mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {evaluate,score} from '../scripts/evaluate-local-chat.mjs'
import {createChat,models} from '../console/local-chat.mjs'

test('claims without evidence, wrong actions and an obsolete handoff fail',()=>{
 assert.deepEqual(score('approval',[{part:'已打开'}],'abc'),['card'])
 assert.ok(score('approval',[{mac:{keys:['activity','hardware'],expires:42}}],'abc').includes('card'))
 assert.deepEqual(score('edit',[{part:'done'}],'abc'),['read','preview'])
 const events=[{step:'README.md · 10'},{step:'docs/HANDOFF_2026-11-10.md · 10'},{part:'库存 1234567 INV-842 重复 INV-123'}]
 assert.deepEqual(score('handoff',events,'123456789'),['issue'])
})
test('evaluation uses disposable fixtures and reports only metadata',async()=>{
 let dir
 const [r]=await evaluate(models[0],['edit'],async({root,emit})=>{dir=root;emit({part:'private output'})})
 assert.equal(r.passed,false)
 assert.doesNotMatch(JSON.stringify(r),/private output/)
 await assert.rejects(access(dir))
})
test('evaluation can be stopped and history persists across service restarts',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'oc-eval-log-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const open=()=>createChat(dir,undefined,undefined,()=>[])
 const chat=await open()
 await assert.rejects(chat({action:'evaluate',model:'wrong'}))
 await chat({action:'evaluate',model:models[0]})
 await assert.rejects(chat({action:'evaluate',model:models[0]}),/busy/)
 await chat({action:'stopEvaluation'})
 for(let i=0;i<100&&(await chat({action:'list'})).active;i++)await new Promise(resolve=>setTimeout(resolve,20))
 const data=await (await open())({action:'evaluations'})
 assert.equal(data.reports[0].state,'stopped')
})
