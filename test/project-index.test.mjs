import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile,mkdir,unlink,realpath} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {projectIndex,indexSummary} from '../console/project-index.mjs'
import {repository} from '../console/local-chat.mjs'

test('index reuses unchanged Git blobs, drops deleted excerpts and isolates branches',async t=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'oc-index-')))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const repo=join(dir,'repo')
 await mkdir(repo)
 const git=(...args)=>execFileSync('/usr/bin/git',args,{cwd:repo,encoding:'utf8'})
 git('init','-q')
 const g={key:'a',slug:'team/app',branch:'main'}
 const save=()=>{
  git('add','.')
  git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','revision')
 }
 const reads=[]
 async function index(){
  const read=await repository(repo)
  const remote={git,revision:git('rev-parse','HEAD').trim()}
  return projectIndex(dir,g,remote,(args,internal)=>{
   if(!internal)reads.push(args.path)
   return read(args,internal)
  },()=>{})
 }
 await writeFile(join(repo,'README.md'),'before')
 await writeFile(join(repo,'main.ts'),'unchanged')
 await writeFile(join(repo,'ISSUES.md'),'historical issue')
 await writeFile(join(repo,'secret.md'),'excluded')
 save()
 const first=await index()
 assert.equal(reads.length,3)
 assert.deepEqual(await index(),first)
 assert.equal(reads.length,3)
 await writeFile(join(repo,'README.md'),'after')
 await unlink(join(repo,'ISSUES.md'))
 await writeFile(join(repo,'DECISIONS.md'),'new decision')
 save()
 const second=JSON.stringify(await index())
 assert.doesNotMatch(second,/before|historical issue|excluded/)
 assert.match(second,/after/)
 assert.match(second,/new decision/)
 assert.equal(reads.length,5)
 const {count,added,removed,changed,reused}=await indexSummary(dir,g)
 assert.deepEqual([count,added,removed,changed,reused],[3,1,1,1,1])
 assert.equal(await indexSummary(dir,{...g,branch:'next'}),undefined)
 assert.equal(await indexSummary(dir,{...g,slug:'team/other'}),undefined)
})
