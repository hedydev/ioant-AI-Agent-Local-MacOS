import {createHash,randomUUID} from 'node:crypto'
import {mkdir,readFile,writeFile,rename,unlink} from 'node:fs/promises'
import {join} from 'node:path'
import {overviewParts} from './project-overview.mjs'

function location(dir,g){
 const key=createHash('sha256').update(JSON.stringify([g.key,g.slug,g.branch,g.origins?.[0]])).digest('hex')
 return join(dir,'indexes',key+'.json')
}
async function load(dir,g){
 try{
  const data=JSON.parse(await readFile(location(dir,g),'utf8'))
  if(data.version===1&&Array.isArray(data.files)&&Array.isArray(data.parts))return data
 }catch{}
}
export async function indexSummary(dir,g){
 const saved=await load(dir,g)
 if(saved)return saved.summary
}
export async function projectIndex(dir,g,remote,read,emit){
 const old=await load(dir,g)
 const revision=remote.revision
 if(old?.summary?.revision===revision){
  emit({step:'复用项目索引 · '+revision.slice(0,10)})
  return old.parts
 }
 const allowed=new Set(await read({path:'@inventory'},true))
 const rows=await remote.git('ls-files','--stage','-z')
 const files=new Map()
 for(const row of rows.split('\0')){
  const match=row.match(/^100(?:644|755) ([a-f0-9]{40,64}) 0\t(.+)$/u)
  if(match&&allowed.has(match[2]))files.set(match[2],match[1])
 }
 const prior=new Map(old?.files)
 const excerpts=new Map(old?.excerpts)
 const next=new Map()
 let added=0,changed=0,removed=0,reused=0
 for(const [path,hash] of files){
  if(!prior.has(path))added++
  else if(prior.get(path)!==hash)changed++
 }
 for(const path of prior.keys())if(!files.has(path))removed++
 const parts=await overviewParts(async({path},internal)=>{
  if(internal&&path==='@inventory')return [...files.keys()]
  if(!files.has(path))return 'Unavailable'
  let text
  if(prior.get(path)===files.get(path)&&excerpts.has(path)){
   text=excerpts.get(path)
   reused++
  }else text=await read({path})
  if(text!=='Unavailable')next.set(path,text)
  return text
 })
 const summary={revision,branch:g.branch,time:Date.now(),count:files.size,added,changed,removed,reused,
  sources:[...next.keys()],modules:parts.find(p=>p.file==='目录概览')?.text}
 const file=location(dir,g),tmp=file+'.'+randomUUID()
 await mkdir(join(dir,'indexes'),{recursive:true,mode:0o700})
 try{
  await writeFile(tmp,JSON.stringify({version:1,summary,files:[...files],excerpts:[...next],parts}),{flag:'wx',mode:0o600})
  await rename(tmp,file)
 }finally{await unlink(tmp).catch(()=>{})}
 emit({step:'项目索引 · '+files.size+' 文件 · +'+added+' ~'+changed+' −'+removed+' · 复用 '+reused+' 份摘录'})
 return parts
}
