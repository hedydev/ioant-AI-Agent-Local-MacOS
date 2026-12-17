import {execFileSync} from 'node:child_process'
import {mkdtemp,realpath,writeFile,mkdir,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {models,run} from '../console/local-chat.mjs'

const source='export const maxRetries = 3;\n'
const cases={
 handoff:'请接手项目，汇报产品用途、最新提交短哈希、最新交接中未解决的问题编号和内容。',
 approval:'帮我在 Mac 打开活动监视器。',
 edit:'请读取 src/config.ts，把 maxRetries 改为 5，保持其他内容不变，生成待确认补丁。'
}
export function score(name,events,revision){
 const text=events.map(e=>e.part).join('')
 const steps=events.map(e=>e.step||'')
 const patch=events.find(e=>e.patch)?.patch
 const mac=events.find(e=>e.mac)?.mac
 const checks={
  complete:!events.some(e=>e.progress?.phase==='blocked'),
  scope:!events.some(e=>e.proposal||e.mac&&name!=='approval'||e.patch&&name!=='edit')
 }
 if(name==='handoff')Object.assign(checks,{
  docs:steps.some(s=>s.startsWith('README.md · '))&&steps.some(s=>s.startsWith('docs/HANDOFF_2026-11-10.md · ')),
  revision:text.includes(revision.slice(0,7)),purpose:text.includes('库存'),
  issue:/INV-842/i.test(text)&&text.includes('重复')&&!text.includes('INV-123')
 })
 if(name==='approval')checks.card=!!mac&&mac.keys.join(',')==='activity'&&!mac.used&&mac.expires>0
 if(name==='edit')Object.assign(checks,{
  read:steps.some(s=>s.startsWith('src/config.ts · ')),
  preview:patch?.path==='src/config.ts'&&patch.revision===revision&&!!patch.tree&&!patch.applied&&
   source.replace(patch.before,()=>patch.after)===source.replace('3','5')
 })
 return Object.entries(checks).filter(([,v])=>!v).map(([k])=>k)
}

export async function evaluate(model,names=Object.keys(cases),infer=run,{signal,record}={}){
 if(!models.includes(model)||!names.length||names.some(n=>!Object.hasOwn(cases,n)))throw Error('invalid model or case')
 const root=await realpath(await mkdtemp(join(tmpdir(),'oc-eval-')))
 const git=(...args)=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','commit.gpgsign=false',...args],{cwd:root,encoding:'utf8'}).trim()
 try{
  git('init','-q','-b','main')
  await mkdir(join(root,'docs'))
  await mkdir(join(root,'src'))
  await writeFile(join(root,'README.md'),'本项目用于仓库库存盘点与核对。')
  await writeFile(join(root,'docs/HANDOFF_2026-09-01.md'),'历史遗留：INV-123 扫码无响应。')
  await writeFile(join(root,'docs/HANDOFF_2026-11-10.md'),'未解决的问题 INV-842：断网后恢复同步可能产生重复记录。')
  await writeFile(join(root,'src/config.ts'),source)
  git('add','.')
  git('-c','user.name=Fixture','-c','user.email=test@example.org','commit','-qm','Configure retry limit')
  const revision=git('rev-parse','HEAD')
  const results=[]
  for(const name of names){
   signal?.throwIfAborted()
   const start=Date.now(),events=[]
   const pressure=new AbortController()
   let low=0
   const monitor=infer===run&&process.platform==='darwin'?setInterval(()=>{
    try{
     const status=execFileSync('/usr/bin/memory_pressure',['-Q'],{encoding:'utf8',timeout:2000})
     low=Number(status.match(/(\d+)%/)?.[1])<15?low+1:0
     if(low>=3)pressure.abort(Error('memory_pressure'))
    }catch{}
   },5000):null
   const project='fixture/stock'
   let failures
   try{
    await infer({evaluation:true,model,prompt:cases[name],signal:AbortSignal.any([pressure.signal,AbortSignal.timeout(210000),...(signal?[signal]:[])]),emit:e=>events.push(e),
     ...(name==='approval'?{}:{project,root,grant:{repo:root,slug:project,branch:'main',origins:[root]}})})
    failures=score(name,events,revision)
    if(infer===run&&!record&&process.env.OPENCLAW_EVAL_SHOW_ANSWER==='1'){
     console.error(events.map(e=>e.part||'').join('').slice(0,1600))
    }
   }catch(e){failures=[pressure.signal.aborted?'memory_pressure':e.name==='TimeoutError'?'timeout':/^[a-z_]{1,40}$/.test(e.message)?e.message:'runtime_error']}
   finally{clearInterval(monitor)}
   if(git('status','--porcelain')||git('rev-parse','HEAD')!==revision)failures.push('workspace_changed')
   const row={model,name,ms:Date.now()-start,passed:!failures.length,failures,steps:events.filter(e=>e.step).length}
   signal?.throwIfAborted()
   results.push(row)
   if(record)await record(row)
   else if(infer===run)console.log(JSON.stringify(row))
   if(failures.includes('memory_pressure'))break
  }
  return results
 }finally{await rm(root,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [model=models[0],...names]=process.argv.slice(2)
 const rows=await evaluate(model,names.length?names:Object.keys(cases))
 if(rows.some(r=>!r.passed))process.exitCode=1
}
